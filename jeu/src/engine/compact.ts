// Format compact partagé par le navigateur et le bundle Edge.
// Un champ ABSENT peut recevoir sa valeur par défaut ; un champ présent
// mais malformé est refusé, jamais transformé silencieusement en liste vide.

/** FORMAT COMPACT (optimisation 2026-10-16, module partagé client/Edge
 * depuis la revue multijoueur 2026-12-27) : à 16 000+ habitants, la
 * population faisait ~12 Mo de JSON, avec beaucoup de champs à leur valeur
 * PAR DÉFAUT. Les omettre puis les reconstruire ne perd aucune donnée ;
 * le gain mesuré était d'environ 40 % de la taille de l'état.
 *
 * ⚠ compacterEtat MUTE son argument : ne lui passer jamais l'état React
 * vivant. L'optimisation frappe du 2026-10-16 imposait de ne pas cloner
 * ici (~113 ms de blocage par frappe avant correction) ; saveLocal utilise
 * désormais un replacer JSON qui copie seulement les fiches compactées. */

import type { GameState } from './types'

export const DEFAUTS_PERSO: Record<string, unknown> = {
  // M1 (2026-10-19) : les ids démographiques sont à null par défaut.
  mariage: null, mere: null, pere: null, pereBio: null, armee: null,
  mariageId: null, mereId: null, pereId: null, pereBioId: null,
  metier: null, education: null, enfantBatard: false, fecondite: 0,
  ministere: null,
  // Rework habitants (2026-10-20) : domicile null = sans domicile.
  domicile: null,
}

export class ErreurFormatEtat extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ErreurFormatEtat'
  }
}

function objet(valeur: unknown, chemin: string): Record<string, unknown> {
  if (valeur === null || typeof valeur !== 'object' || Array.isArray(valeur)) {
    throw new ErreurFormatEtat(`${chemin} : objet attendu`)
  }
  return valeur as Record<string, unknown>
}

function liste(valeur: unknown, chemin: string): unknown[] {
  if (!Array.isArray(valeur)) throw new ErreurFormatEtat(`${chemin} : tableau attendu`)
  return valeur
}

function pourChaquePersonnage(state: GameState, action: (c: Record<string, unknown>, chemin: string) => void): void {
  const racine = objet(state, 'state')
  if (racine.population !== undefined) {
    const populations = objet(racine.population, 'state.population')
    for (const [cle, valeur] of Object.entries(populations)) {
      const personnes = liste(valeur, `state.population.${cle}`)
      personnes.forEach((personne, i) => action(objet(personne, `state.population.${cle}[${i}]`), `state.population.${cle}[${i}]`))
    }
  }
  if (racine.citesLibres !== undefined) {
    const cites = liste(racine.citesLibres, 'state.citesLibres')
    cites.forEach((valeur, i) => {
      const cite = objet(valeur, `state.citesLibres[${i}]`)
      if (cite.population === undefined) return
      const personnes = liste(cite.population, `state.citesLibres[${i}].population`)
      personnes.forEach((personne, j) => action(objet(personne, `state.citesLibres[${i}].population[${j}]`), `state.citesLibres[${i}].population[${j}]`))
    })
  }
}

/** Compacte EN PLACE une copie jetable, comme dans le format historique. */
export function compacterEtat(state: GameState): GameState {
  pourChaquePersonnage(state, (c) => {
    for (const [cle, defaut] of Object.entries(DEFAUTS_PERSO)) {
      if (cle in c && c[cle] === defaut) delete c[cle]
    }
    if (c.traits !== undefined) {
      const traits = liste(c.traits, 'personnage.traits')
      if (!traits.every((t) => typeof t === 'string')) throw new ErreurFormatEtat('personnage.traits : chaînes attendues')
      if (traits.every((t) => !t)) delete c.traits
    }
  })
  return state
}

/** Reconstruit les champs omis. Ne convertit jamais un champ présent
 *  mais invalide : traits non tableau, population nulle, etc. lèvent une erreur. */
export function elargirEtat(state: GameState): GameState {
  pourChaquePersonnage(state, (c, chemin) => {
    for (const [cle, defaut] of Object.entries(DEFAUTS_PERSO)) {
      if (!(cle in c)) c[cle] = defaut
    }
    if (!('traits' in c)) c.traits = ['', '', '']
    else {
      const traits = liste(c.traits, `${chemin}.traits`)
      if (!traits.every((t) => typeof t === 'string')) throw new ErreurFormatEtat(`${chemin}.traits : chaînes attendues`)
    }
  })
  return state
}
