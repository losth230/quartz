// Outbox locale persistante et idempotente. Une action n'est retirée qu'après
// confirmation distante ET relecture locale anti-course après le await réseau.

import {
  canonicaliserNouvelEvenement, empreinteEvenement, validerSalon,
  echecOperation, succesOperation,
  type EvenementDistance, type NouvelleEvenement, type ResultatOperation,
} from '../supabase/operations'
import { jsonCanonique } from '../supabase/jsonStrict'

export interface StockageOutbox {
  getItem(cle: string): string | null
  setItem(cle: string, valeur: string): void
  removeItem(cle: string): void
  keys(): string[]
}

export interface EvenementOutbox extends NouvelleEvenement { empreinte: string }
export type EnvoyeurOutbox = (e: NouvelleEvenement) => Promise<ResultatOperation<EvenementDistance>>

export class ErreurOutbox extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ErreurOutbox'
  }
}

const PREFIXE = 'cpe.outbox.v1.'
const cleStockage = (salon: string) => PREFIXE + encodeURIComponent(salon)

export function nouvelleCleClient(prefixe = 'evt'): string {
  const alea = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
  return `${prefixe}:${alea}`
}

export function cleClientSection(salon: string, tour: number, joueur: number): string {
  return `section:${tour}:${joueur}:${salon}`
}

export class FileEvenements {
  private readonly courses = new Map<string, Promise<ResultatOperation<{ confirmes: number; restantes: number }>>>()
  private readonly stockage: StockageOutbox
  private readonly envoyeur: EnvoyeurOutbox

  constructor(stockage: StockageOutbox, envoyeur: EnvoyeurOutbox) {
    this.stockage = stockage
    this.envoyeur = envoyeur
  }

  lister(salon: string): EvenementOutbox[] {
    if (!validerSalon(salon)) throw new ErreurOutbox('Outbox : salon invalide')
    let brut: string | null
    try { brut = this.stockage.getItem(cleStockage(salon)) } catch (e) {
      throw new ErreurOutbox(`Outbox illisible : ${String(e)}`)
    }
    if (brut === null) return []
    try {
      const racine = JSON.parse(brut) as unknown
      if (!racine || typeof racine !== 'object' || Array.isArray(racine)) throw new Error('racine invalide')
      const r = racine as Record<string, unknown>
      if (r.version !== 1 || !Array.isArray(r.evenements)) throw new Error('version ou liste invalide')
      const vus = new Set<string>()
      return r.evenements.map((brutEvenement, i) => {
        if (!brutEvenement || typeof brutEvenement !== 'object' || Array.isArray(brutEvenement)) throw new Error(`événement ${i} invalide`)
        const brutRecord = brutEvenement as Record<string, unknown>
        const evenement = canonicaliserNouvelEvenement({
          salon: brutRecord.salon as string,
          tour: brutRecord.tour as number,
          joueur: brutRecord.joueur as number,
          type: brutRecord.type as string,
          payload: brutRecord.payload as Record<string, unknown>,
          cleClient: brutRecord.cleClient as string,
        })
        if (evenement.salon !== salon) throw new Error('événement rangé dans un autre salon')
        const empreinte = empreinteEvenement(evenement)
        if (brutRecord.empreinte !== empreinte) throw new Error(`empreinte invalide pour ${evenement.cleClient}`)
        if (vus.has(evenement.cleClient)) throw new Error(`cle_client dupliquée : ${evenement.cleClient}`)
        vus.add(evenement.cleClient)
        return { ...evenement, empreinte }
      })
    } catch (e) {
      throw new ErreurOutbox(`Outbox corrompue pour ${salon} : ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  private ecrire(salon: string, evenements: EvenementOutbox[]): void {
    const brut = jsonCanonique({ version: 1, evenements })
    try {
      this.stockage.setItem(cleStockage(salon), brut)
      // Détecte une écriture concurrente immédiate au lieu d'écraser son résultat.
      if (this.stockage.getItem(cleStockage(salon)) !== brut) throw new Error('écriture concurrente détectée')
    } catch (e) {
      throw new ErreurOutbox(`Outbox non persistante pour ${salon} : ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  enfiler(entree: NouvelleEvenement): EvenementOutbox {
    const evenement = canonicaliserNouvelEvenement(entree)
    const empreinte = empreinteEvenement(evenement)
    const evenements = this.lister(evenement.salon)
    const memeCle = evenements.find((e) => e.cleClient === evenement.cleClient)
    if (memeCle) {
      if (memeCle.empreinte === empreinte) return memeCle
      throw new ErreurOutbox(`Conflit de cle_client ${evenement.cleClient} : payload différent, aucun écrasement`)
    }
    if (evenement.type === 'section' && evenements.some((e) => e.type === 'section'
      && e.tour === evenement.tour && e.joueur === evenement.joueur)) {
      throw new ErreurOutbox(`Une autre clé a déjà réservé la section J${evenement.joueur} au tour ${evenement.tour}`)
    }
    const ajout = { ...evenement, empreinte }
    this.ecrire(evenement.salon, [...evenements, ajout])
    return ajout
  }

  private retirerSiIdentique(salon: string, cleClient: string, empreinte: string): boolean {
    const evenements = this.lister(salon)
    const courant = evenements.find((e) => e.cleClient === cleClient)
    if (!courant) return false
    if (courant.empreinte !== empreinte) throw new ErreurOutbox(`L'événement ${cleClient} a changé pendant son envoi ; conservation locale`)
    this.ecrire(salon, evenements.filter((e) => e.cleClient !== cleClient))
    return true
  }

  purger(salon: string): void {
    if (!validerSalon(salon)) throw new ErreurOutbox('Outbox : salon invalide')
    try {
      this.stockage.removeItem(cleStockage(salon))
      if (this.stockage.getItem(cleStockage(salon)) !== null) throw new Error('suppression non confirmée')
    } catch (e) {
      throw new ErreurOutbox(`Purge de l'outbox impossible : ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  /** Reset local explicite : purge toutes les files de CE navigateur, y
   * compris une file orpheline dont le salon n'est plus dans le store. */
  purgerTout(): number {
    let cles: string[]
    try { cles = this.stockage.keys().filter((cle) => cle.startsWith(PREFIXE)) } catch (e) {
      throw new ErreurOutbox(`Énumération de l'outbox impossible : ${e instanceof Error ? e.message : String(e)}`)
    }
    for (const cle of cles) {
      try {
        this.stockage.removeItem(cle)
        if (this.stockage.getItem(cle) !== null) throw new Error('suppression non confirmée')
      } catch (e) {
        throw new ErreurOutbox(`Purge globale de l'outbox impossible sur ${cle} : ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    return cles.length
  }

  pousser(salon: string): Promise<ResultatOperation<{ confirmes: number; restantes: number }>> {
    const course = this.courses.get(salon)
    if (course) return course
    const promise = this.pousserSerie(salon).finally(() => this.courses.delete(salon))
    this.courses.set(salon, promise)
    return promise
  }

  private async pousserSerie(salon: string): Promise<ResultatOperation<{ confirmes: number; restantes: number }>> {
    let snapshot: EvenementOutbox[]
    try { snapshot = this.lister(salon) } catch (e) {
      return echecOperation('PERSISTANCE', e instanceof Error ? e.message : String(e), true)
    }
    let confirmes = 0
    for (const precedent of snapshot) {
      let courant: EvenementOutbox | undefined
      try {
        courant = this.lister(salon).find((e) => e.cleClient === precedent.cleClient)
      } catch (e) {
        return echecOperation('PERSISTANCE', e instanceof Error ? e.message : String(e), true)
      }
      if (!courant) continue // une autre passe l'a déjà confirmé et retiré
      if (courant.empreinte !== precedent.empreinte) {
        return echecOperation('CONFLIT_CLE', `L'événement ${courant.cleClient} a changé avant l'envoi`, true)
      }
      const envoye = courant
      let resultat: ResultatOperation<EvenementDistance>
      try { resultat = await this.envoyeur(envoye) } catch (e) {
        return echecOperation('RESEAU', `Envoi ${envoye.cleClient} interrompu : ${e instanceof Error ? e.message : String(e)}`, false, true)
      }
      // Relecture APRÈS await : ne jamais retirer une version nouvelle ou une
      // action ajoutée par un autre onglet pendant la requête réseau.
      try {
        const apres = this.lister(salon)
        const relu = apres.find((e) => e.cleClient === envoye.cleClient)
        if (relu && relu.empreinte !== envoye.empreinte) {
          return echecOperation('CONFLIT_CLE', `L'événement ${relu.cleClient} a changé pendant l'envoi ; nouvelle version conservée`, true)
        }
        if (!resultat.ok) return resultat
        if (relu) this.retirerSiIdentique(salon, relu.cleClient, relu.empreinte)
        confirmes++
      } catch (e) {
        return echecOperation('PERSISTANCE', e instanceof Error ? e.message : String(e), true)
      }
    }
    try {
      return succesOperation({ confirmes, restantes: this.lister(salon).length })
    } catch (e) {
      return echecOperation('PERSISTANCE', e instanceof Error ? e.message : String(e), true)
    }
  }
}
