// Validations pures de la Edge Function, exécutables hors Deno.
// Toute forme invalide est un échec explicite : jamais une liste vide de repli.

export type ResultatValidation<T> = { ok: true; valeur: T } | { ok: false; erreur: string }

export function estObjet(valeur: unknown): valeur is Record<string, unknown> {
  return valeur !== null && typeof valeur === 'object' && !Array.isArray(valeur)
}

export function estEntier(valeur: unknown, min = 0): valeur is number {
  return typeof valeur === 'number' && Number.isInteger(valeur) && valeur >= min
}

/** JSON strict : les nombres non finis, undefined, cycles et objets à
 * prototype personnalisé sont refusés même si JSON.stringify les transformait. */
export function jsonValide(valeur: unknown): boolean {
  const actifs = new WeakSet<object>()
  const visiter = (v: unknown): boolean => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return true
    if (typeof v === 'number') return Number.isFinite(v)
    if (v === undefined || typeof v !== 'object') return false
    if (actifs.has(v)) return false
    actifs.add(v)
    try {
      if (Array.isArray(v)) {
        for (let i = 0; i < v.length; i++) if (!(i in v) || !visiter(v[i])) return false
        return true
      }
      const proto = Object.getPrototypeOf(v) as unknown
      if (proto !== Object.prototype && proto !== null) return false
      if (Object.getOwnPropertySymbols(v).some((s) => Object.prototype.propertyIsEnumerable.call(v, s))) return false
      return Object.values(v).every(visiter)
    } finally { actifs.delete(v) }
  }
  return visiter(valeur)
}

export function salonServeurValide(valeur: unknown): valeur is string {
  return typeof valeur === 'string' && valeur.length > 0 && valeur.length <= 128
    && valeur.trim() === valeur && valeur !== '__config__' && !/[\u0000-\u001f]/.test(valeur)
}

export function coherenceTourServeur(tour: unknown, tourPublie: unknown): string | null {
  if (!estEntier(tour, 1)) return 'state.turn doit être un entier ≥ 1'
  if (!estEntier(tourPublie, 0)) return 'tour_publie doit être un entier ≥ 0'
  if (tour === 1 && tourPublie !== 0) return 'tour initial 1 : tour_publie doit valoir 0'
  if (typeof tour === 'number' && tour > 1 && tourPublie !== tour) return 'après le tour initial, tour_publie doit égaler state.turn'
  return null
}

export interface ReferenceServeur {
  id: string
  state: Record<string, unknown>
  tourPublie: number
  updatedAt: string
  updatedBy: string
  attendus: number[]
}

export function validerReferenceServeur(ligne: unknown, salon: string): ResultatValidation<ReferenceServeur> {
  if (!estObjet(ligne) || !jsonValide(ligne) || ligne.id !== salon || !estObjet(ligne.state)) {
    return { ok: false, erreur: 'FORME_INVALIDE : ligne de salon ou state invalide' }
  }
  const coherence = coherenceTourServeur(ligne.state.turn, ligne.tour_publie)
  if (coherence) return { ok: false, erreur: `FORME_INVALIDE : ${coherence}` }
  const players = ligne.state.players
  if (!Array.isArray(players) || players.length === 0 || !estObjet(ligne.state.population)) {
    return { ok: false, erreur: 'FORME_INVALIDE : players non vide et population objet requis' }
  }
  const attendus: number[] = []
  for (const p of players) {
    if (!estObjet(p) || !estEntier(p.n, 1) || attendus.includes(p.n)) {
      return { ok: false, erreur: 'FORME_INVALIDE : siège de référence invalide ou dupliqué' }
    }
    attendus.push(p.n)
  }
  for (const n of attendus) {
    if (!Array.isArray(ligne.state.population[n])) {
      return { ok: false, erreur: `FORME_INVALIDE : state.population[${n}] doit être un tableau` }
    }
  }
  for (const cle of ['log', 'history', 'routesCommerce', 'citesLibres', 'dogmes', 'dogmesBonus']) {
    if (ligne.state[cle] !== undefined && !Array.isArray(ligne.state[cle])) {
      return { ok: false, erreur: `FORME_INVALIDE : state.${cle} doit être un tableau` }
    }
  }
  if (typeof ligne.updated_at !== 'string' || !ligne.updated_at
    || typeof ligne.updated_by !== 'string' || !ligne.updated_by.trim()) {
    return { ok: false, erreur: 'FORME_INVALIDE : updated_at/updated_by absents ou malformés' }
  }
  return {
    ok: true,
    valeur: {
      id: salon, state: ligne.state, tourPublie: ligne.tour_publie as number,
      updatedAt: ligne.updated_at,
      updatedBy: ligne.updated_by,
      attendus,
    },
  }
}

export function validerConfigServeur(ligne: unknown): ResultatValidation<Record<string, unknown>> {
  if (ligne === null) return { ok: false, erreur: 'CONFIG_ABSENTE : publiez la configuration mondiale avant de résoudre' }
  if (!estObjet(ligne) || !jsonValide(ligne) || ligne.id !== '__config__'
    || !estObjet(ligne.state) || !estObjet(ligne.state.config)) {
    return { ok: false, erreur: 'FORME_INVALIDE : ligne de configuration mondiale invalide' }
  }
  return { ok: true, valeur: ligne.state.config }
}

export function sectionServeurValide(section: unknown, tour: number, joueur: number): section is Record<string, unknown> {
  if (!estObjet(section) || !jsonValide(section) || !estObjet(section.player)) return false
  return section.tour === tour && section.player.n === joueur
    && Array.isArray(section.population) && Array.isArray(section.routes)
    && Array.isArray(section.citesLibres) && Array.isArray(section.log)
}

function cleDetenteurValide(v: unknown): boolean {
  if (!estObjet(v)) return false
  return (v.kind === 'joueur' && estEntier(v.n, 1))
    || (v.kind === 'cite' && typeof v.nom === 'string' && v.nom.length > 0)
}

export function payloadEvenementServeurValide(type: string, payload: Record<string, unknown>): boolean {
  if (type === 'transfert_ville') {
    const commun = typeof payload.ville === 'string' && payload.ville.length > 0
      && estEntier(payload.src, 1) && estEntier(payload.dst, 1) && payload.src !== payload.dst
    if (!commun) return false
    // Ancien format lisible si la ville est encore chez la source ; les
    // nouveaux clients joignent villeObj + deplaces pour la matérialiser.
    if (payload.villeObj !== undefined && !estObjet(payload.villeObj)) return false
    if (payload.deplaces !== undefined && !Array.isArray(payload.deplaces)) return false
    return true
  }
  if (type === 'transfert_pop') {
    return estObjet(payload.personnage) && typeof payload.personnage.id === 'string'
      && cleDetenteurValide(payload.src) && cleDetenteurValide(payload.dst)
  }
  return false
}

export interface EvenementServeur {
  id: number
  salon: string
  tour: number
  joueur: number
  type: string
  payload: Record<string, unknown>
  cleClient: string
}

export interface BarriereServeur {
  evenements: EvenementServeur[]
  sections: Record<string, Record<string, unknown>>
  partages: EvenementServeur[]
  manquants: number[]
}

function siegePayloadValide(e: EvenementServeur, attendus: number[]): boolean {
  if (e.type === 'transfert_ville') return attendus.includes(e.payload.src as number) && attendus.includes(e.payload.dst as number)
  if (e.type === 'transfert_pop') {
    for (const cle of [e.payload.src, e.payload.dst]) {
      if (estObjet(cle) && cle.kind === 'joueur' && !attendus.includes(cle.n as number)) return false
    }
  }
  return true
}

export function analyserBarriereServeur(
  data: unknown, salon: string, tour: number, attendus: number[],
): ResultatValidation<BarriereServeur> {
  if (!Array.isArray(data) || !jsonValide(data)) return { ok: false, erreur: 'FORME_INVALIDE : cp_events data null ou non tableau' }
  if (attendus.length === 0 || new Set(attendus).size !== attendus.length || attendus.some((n) => !estEntier(n, 1))) {
    return { ok: false, erreur: 'FORME_INVALIDE : sièges attendus invalides ou dupliqués' }
  }
  const evenements: EvenementServeur[] = []
  const ids = new Set<number>()
  const cles = new Set<string>()
  const sections: Record<string, Record<string, unknown>> = {}
  const partages: EvenementServeur[] = []
  const prets = new Set<number>()
  for (const ligne of data) {
    if (!estObjet(ligne) || !estEntier(ligne.id, 1) || ids.has(ligne.id)
      || ligne.salon !== salon || ligne.tour !== tour || !estEntier(ligne.joueur, 1)
      || typeof ligne.type !== 'string' || typeof ligne.cle_client !== 'string'
      || !ligne.cle_client || ligne.cle_client.length > 256 || !estObjet(ligne.payload)
      || cles.has(ligne.cle_client)) {
      return { ok: false, erreur: 'FORME_INVALIDE : ligne cp_events malformée, dupliquée ou d’un autre tour/salon' }
    }
    ids.add(ligne.id)
    cles.add(ligne.cle_client)
    const e: EvenementServeur = {
      id: ligne.id, salon, tour, joueur: ligne.joueur, type: ligne.type,
      payload: ligne.payload, cleClient: ligne.cle_client,
    }
    if (!attendus.includes(e.joueur)) return { ok: false, erreur: `FORME_INVALIDE : événement étranger au siège J${e.joueur}` }
    if (e.type === 'section') {
      if (!sectionServeurValide(e.payload, tour, e.joueur)) return { ok: false, erreur: `FORME_INVALIDE : section J${e.joueur} incomplète ou malformée` }
      if (prets.has(e.joueur)) return { ok: false, erreur: `FORME_INVALIDE : section dupliquée pour J${e.joueur}` }
      prets.add(e.joueur)
      sections[String(e.joueur)] = e.payload
    } else {
      if (!payloadEvenementServeurValide(e.type, e.payload) || !siegePayloadValide(e, attendus)) {
        return { ok: false, erreur: `FORME_INVALIDE : événement partagé invalide ${e.type}` }
      }
      partages.push(e)
    }
    evenements.push(e)
  }
  evenements.sort((a, b) => a.id - b.id)
  partages.sort((a, b) => a.id - b.id)
  return { ok: true, valeur: { evenements, sections, partages, manquants: attendus.filter((n) => !prets.has(n)) } }
}
