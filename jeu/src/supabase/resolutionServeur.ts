// Appel de la Edge Function avec classification explicite des issues.
// Un refus HTTP métier n'est jamais retryé ni contourné par un calcul local.
// Après un échec réseau/404/5xx, le repli local reste possible mais son
// issue d'écriture peut être incertaine : le CAS et la relecture décident.

export interface ReponseResolutionHttp {
  status: number
  statusText?: string
  json(): Promise<unknown>
}

export type AppelResolution = () => Promise<ReponseResolutionHttp>

export interface ResolutionServeurSucces {
  ok: true
  tour: number
  dejaPublie: boolean
  essais: number
}

export type CodeErreurResolutionServeur = 'REFUS_DEFINITIF' | 'RESEAU' | 'FORME_INVALIDE'

export interface ResolutionServeurEchec {
  ok: false
  code: CodeErreurResolutionServeur
  error: string
  definitif: boolean
  incertain: boolean
  repliLocalAutorise: boolean
  retryable: boolean
  essais: number
}

export type ResultatResolutionServeur = ResolutionServeurSucces | ResolutionServeurEchec

export function repliLocalAutorise(resultat: ResultatResolutionServeur): boolean {
  return !resultat.ok && resultat.repliLocalAutorise
}

function estObjet(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

function messageCorps(corps: unknown): string {
  if (estObjet(corps) && typeof corps.error === 'string') return corps.error
  if (estObjet(corps) && typeof corps.message === 'string') return corps.message
  return ''
}

async function lireCorps(reponse: ReponseResolutionHttp): Promise<{ corps?: unknown; erreur?: string }> {
  try { return { corps: await reponse.json() } } catch (e) {
    return { erreur: e instanceof Error ? e.message : String(e) }
  }
}

function succesDeCorps(corps: unknown, tourDemande: number, essais: number): ResolutionServeurSucces | ResolutionServeurEchec {
  const invalide = (): ResolutionServeurEchec => ({
    ok: false, code: 'FORME_INVALIDE', error: 'Réponse 200 de resoudre-tour malformée ; relire le salon avant toute décision',
    definitif: false, incertain: true, repliLocalAutorise: false, retryable: false, essais,
  })
  if (!estObjet(corps)) return invalide()
  const tour = corps.tour
  const dejaPublie = corps.dejaPublie
  const tourAttendu = tourDemande + 1
  if (corps.ok !== true || typeof tour !== 'number' || !Number.isInteger(tour)
    || (tour !== tourAttendu && !(dejaPublie === true && tour > tourAttendu))
    || (dejaPublie !== undefined && typeof dejaPublie !== 'boolean')) {
    return invalide()
  }
  return { ok: true, tour, dejaPublie: dejaPublie === true, essais }
}

export interface OptionsResolutionServeur {
  maxEssais?: number
  attendre?: (delaiMs: number, essai: number) => Promise<void>
  delaiBaseMs?: number
}

/** Exécute au maximum deux essais par défaut. Seuls une exception réseau,
 * un 404 ou un 5xx sont retryables. Tout autre 4xx est un refus définitif.
 * Une réponse 200 malformée est incertaine : relecture obligatoire, jamais
 * de repli automatique. */
export async function executerResolutionServeur(
  appeler: AppelResolution,
  tourDemande: number,
  options: OptionsResolutionServeur = {},
): Promise<ResultatResolutionServeur> {
  if (!Number.isInteger(tourDemande) || tourDemande < 1) {
    return { ok: false, code: 'FORME_INVALIDE', error: 'Tour de résolution invalide', definitif: true, incertain: false, repliLocalAutorise: false, retryable: false, essais: 0 }
  }
  const maxEssais = Math.max(1, Math.min(2, options.maxEssais ?? 2))
  const attendre = options.attendre ?? ((delaiMs: number) => new Promise<void>((resolve) => setTimeout(resolve, delaiMs)))
  const delaiBaseMs = options.delaiBaseMs ?? 500
  let dernierReseau: ResolutionServeurEchec | null = null
  // Une réponse perdue ou un 5xx ne prouve pas que la résolution n'a pas
  // abouti. Cette incertitude doit survivre à un refus définitif lors d'un
  // essai suivant : le store devra alors relire, jamais recalculer local.
  let tentativePrecedenteIncertaine = false

  for (let essai = 1; essai <= maxEssais; essai++) {
    let reponse: ReponseResolutionHttp
    try {
      reponse = await appeler()
    } catch (e) {
      tentativePrecedenteIncertaine = true
      dernierReseau = {
        ok: false, code: 'RESEAU', error: `Résolution serveur, essai ${essai} : ${e instanceof Error ? e.message : String(e)}`,
        definitif: false, incertain: true, repliLocalAutorise: essai === maxEssais,
        retryable: essai < maxEssais, essais: essai,
      }
      if (essai < maxEssais) await attendre(delaiBaseMs * essai, essai)
      continue
    }

    const statut = reponse.status
    const { corps, erreur: erreurJson } = await lireCorps(reponse)
    if (statut >= 200 && statut < 300) {
      if (erreurJson) {
        return { ok: false, code: 'FORME_INVALIDE', error: `Réponse de résolution non JSON : ${erreurJson} ; relire le salon`, definitif: false, incertain: true, repliLocalAutorise: false, retryable: false, essais: essai }
      }
      return succesDeCorps(corps, tourDemande, essai)
    }

    const detail = messageCorps(corps) || erreurJson || reponse.statusText || `HTTP ${statut}`
    const definitif = [400, 401, 403, 408, 409, 429].includes(statut)
      || (statut >= 400 && statut < 500 && statut !== 404)
    if (definitif) {
      const relectureRequise = tentativePrecedenteIncertaine
        ? ' ; une tentative précédente a pu aboutir : relecture obligatoire, aucun repli local'
        : ''
      return {
        ok: false, code: 'REFUS_DEFINITIF', error: `Résolution refusée (HTTP ${statut}) : ${detail}${relectureRequise}`,
        definitif: true, incertain: tentativePrecedenteIncertaine, repliLocalAutorise: false, retryable: false, essais: essai,
      }
    }

    const retryableHttp = statut === 404 || statut >= 500
    if (statut >= 500) tentativePrecedenteIncertaine = true
    dernierReseau = {
      ok: false, code: 'RESEAU', error: `Résolution serveur indisponible (HTTP ${statut}, essai ${essai}) : ${detail}`,
      definitif: false, incertain: tentativePrecedenteIncertaine,
      repliLocalAutorise: !retryableHttp || essai === maxEssais,
      retryable: retryableHttp && essai < maxEssais, essais: essai,
    }
    if (!retryableHttp) return { ...dernierReseau, repliLocalAutorise: false, retryable: false }
    if (essai < maxEssais) await attendre(delaiBaseMs * essai, essai)
  }

  return dernierReseau ?? {
    ok: false, code: 'RESEAU', error: 'Résolution serveur interrompue', definitif: false,
    incertain: true, repliLocalAutorise: true, retryable: false, essais: maxEssais,
  }
}
