// ══════════════════════════════════════════════════════════════════════
//  Persistance locale (localStorage) — mode solo/hotseat
//  + configuration COMMUNE à toutes les parties (clé dédiée).
// ══════════════════════════════════════════════════════════════════════

import type { GameState } from '../engine/types'
import { cloneDefaultConfig, type GameConfig } from '../config/defaultConfig'
import { compacterEtat, elargirEtat, DEFAUTS_PERSO } from '../engine/compact'

export { compacterEtat, elargirEtat }

const KEY = 'chasse-et-peche:save'
const CONFIG_KEY = 'chasse-et-peche:config'

export function saveLocal(state: GameState): boolean {
  try {
    // OPTIMISATION (2026-10-19) : plus AUCUN structuredClone ici —
    //  l'ancien chemin clonait l'état COMPLET (~5 Mo en fin de partie)
    //  juste pour protéger compacterEtat (qui mute), alors qu'update()
    //  avait déjà cloné. Sérialisation par REPLACER : les champs par
    //  défaut (DEFAUTS_PERSO) sont OMIS au stringify — zéro clone,
    //  zéro mutation de l'état React vivant, même format compact sur
    //  disque (elargirEtat reconstruit les champs omis au chargement).
    const dejasCompacts = new WeakSet<object>()
    const json = JSON.stringify(state, (_cle, valeur) => {
      if (!valeur || typeof valeur !== 'object' || Array.isArray(valeur)) return valeur
      if (dejasCompacts.has(valeur)) return valeur
      const obj = valeur as Record<string, unknown>
      // Un personnage est compacté s'il porte un champ par défaut OU
      //  des traits tous vides : on renvoie une COPIE superficielle
      //  sans ces champs (l'original vivant n'est jamais muté).
      let aCompacter = false
      for (const [k, def] of Object.entries(DEFAUTS_PERSO)) {
        if (k in obj && obj[k] === def) { aCompacter = true; break }
      }
      if (!aCompacter && Array.isArray(obj.traits) && (obj.traits as string[]).every((t) => !t)) {
        aCompacter = true
      }
      if (!aCompacter) return valeur
      const copie: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(obj)) {
        if (DEFAUTS_PERSO[k] !== undefined && v === DEFAUTS_PERSO[k]) continue
        if (k === 'traits' && Array.isArray(v) && (v as string[]).every((t) => !t)) continue
        copie[k] = v
      }
      dejasCompacts.add(copie)
      return copie
    })
    localStorage.setItem(KEY, json)
    return true
  } catch {
    return false
  }
}

export function loadLocal(): GameState | null {
  let raw: string | null
  try { raw = localStorage.getItem(KEY) } catch (e) {
    throw new Error(`Sauvegarde locale illisible : ${e instanceof Error ? e.message : String(e)}`)
  }
  // Seule l'absence effective de sauvegarde produit null. Une erreur de
  // lecture, de parsing ou de format est remontée au store pour être visible ;
  // elle ne doit jamais ressembler à une nouvelle partie sans historique.
  if (!raw) return null
  try {
    const state = JSON.parse(raw) as GameState
    if (!state || !Array.isArray(state.players) || state.players.length === 0) {
      throw new Error('players non vide attendu')
    }
    // format compact : reconstruire les champs omis (valeurs par défaut)
    elargirEtat(state)
    // migration : les parties sans config reçoivent la config par défaut
    if (!state.config) state.config = cloneDefaultConfig()
    return state
  } catch (e) {
    throw new Error(`Sauvegarde locale invalide : ${e instanceof Error ? e.message : String(e)}`)
  }
}

export function clearLocal() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

// ── Configuration commune (indépendante des parties) ──────────────────

export function saveGlobalConfig(config: GameConfig): boolean {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config))
    return true
  } catch {
    return false
  }
}

export function loadGlobalConfig(): GameConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_KEY)
    if (!raw) return null
    const config = JSON.parse(raw) as GameConfig
    if (!config || !Array.isArray(config.metiers) || !config.params) return null
    return config
  } catch {
    return null
  }
}

export function exportJson(state: GameState): string {
  return JSON.stringify(state, null, 2)
}

export function importJson(text: string): GameState | null {
  try {
    const state = JSON.parse(text) as GameState
    if (!state || !Array.isArray(state.players) || state.players.length === 0) return null
    if (!state.config) state.config = cloneDefaultConfig()
    // format compact : reconstruire les champs omis (valeurs par défaut)
    elargirEtat(state)
    return state
  } catch {
    return null
  }
}
