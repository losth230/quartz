// Edge Function « resoudre-tour » — résolution stricte et CAS.
// Déploiement : régénérer _engine.mjs depuis src/engine/edge.ts AVANT de
// déployer ce handler avec validation.ts. Ne purge aucun cp_events.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import {
  runTurn, fusionnerSections, rejouerEvenementsPartages, migrerEtat,
  appliquerConfigMondiale, etatReseau, elargirEtat, normaliserEtat,
  canonicaliserJson, jsonCanonique,
} from './_engine.mjs'
import {
  analyserBarriereServeur, salonServeurValide, validerConfigServeur,
  validerReferenceServeur,
} from './validation.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status, headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

function erreur(code: string, message: string, status: number): Response {
  return json({ ok: false, code, error: `${code} : ${message}` }, status)
}

function messageErreur(e: unknown): string {
  return e && typeof e === 'object' && typeof (e as { message?: unknown }).message === 'string'
    ? (e as { message: string }).message
    : String(e)
}

function statutErreur(e: unknown, defaut = 500): number {
  if (!e || typeof e !== 'object') return defaut
  const brut = (e as { status?: unknown; statusCode?: unknown }).status
    ?? (e as { statusCode?: unknown }).statusCode
  return typeof brut === 'number' && Number.isInteger(brut) && brut >= 400 && brut <= 599 ? brut : defaut
}

const COLONNES_REFERENCE = 'id,state,tour_publie,updated_at,updated_by'
const COLONNES_EVENTS = 'id,salon,tour,joueur,type,payload,cle_client'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const corps: unknown = await req.json()
    if (!corps || typeof corps !== 'object' || Array.isArray(corps)) {
      return erreur('FORME_INVALIDE', 'payload JSON objet attendu', 400)
    }
    const { salon, tour } = corps as Record<string, unknown>
    // L'ancien champ « attendus » peut encore être présent pendant le
    // déploiement progressif : il est IGNORÉ. Les sièges viennent de la
    // référence relue, jamais du client.
    if (!salonServeurValide(salon) || typeof tour !== 'number' || !Number.isInteger(tour) || tour < 1) {
      return erreur('FORME_INVALIDE', 'salon et tour entier ≥ 1 requis', 400)
    }

    const url = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !serviceRoleKey) {
      return erreur('CONFIG_SERVEUR_ABSENTE', 'SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis', 500)
    }
    const sb = createClient(
      url,
      serviceRoleKey,
      { auth: { persistSession: false } },
    )

    // 1. Référence stricte et idempotence par tour.
    const { data: row, error: errLecture } = await sb.from('parties_chasse_peche')
      .select(COLONNES_REFERENCE).eq('id', salon).maybeSingle()
    if (errLecture) return erreur('LECTURE_REFUSEE', messageErreur(errLecture), statutErreur(errLecture))
    const referenceLue = validerReferenceServeur(row, salon)
    if (!referenceLue.ok) {
      if (row === null) return erreur('SALON_INTROUVABLE', `salon ${salon} introuvable`, 404)
      return erreur('FORME_INVALIDE', referenceLue.erreur, 400)
    }
    const reference = referenceLue.valeur
    const tourReference = reference.state.turn as number
    if (tour < tourReference || reference.tourPublie > tour) {
      return json({ ok: true, dejaPublie: true, tour: tourReference })
    }
    if (tour > tourReference) {
      return erreur('TOUR_INCOHERENT', `référence au tour ${tourReference}, résolution demandée pour ${tour}`, 409)
    }

    // 2. Configuration mondiale OBLIGATOIRE, lue avant toute migration/fusion.
    const { data: cfgRow, error: errCfg } = await sb.from('parties_chasse_peche')
      .select('id,state').eq('id', '__config__').maybeSingle()
    if (errCfg) return erreur('LECTURE_CONFIG_REFUSEE', messageErreur(errCfg), statutErreur(errCfg))
    const configLue = validerConfigServeur(cfgRow)
    if (!configLue.ok) {
      const absent = cfgRow === null
      return erreur(absent ? 'CONFIG_ABSENTE' : 'FORME_INVALIDE', configLue.erreur, absent ? 409 : 400)
    }
    const config = configLue.valeur

    // 3. Tous les événements du tour, sections ET actions partagées.
    const { data: events, error: errEvents } = await sb.from('cp_events')
      .select(COLONNES_EVENTS).eq('salon', salon).eq('tour', tour)
    if (errEvents) return erreur('LECTURE_EVENTS_REFUSEE', messageErreur(errEvents), statutErreur(errEvents))
    const barriereLue = analyserBarriereServeur(events, salon, tour, reference.attendus)
    if (!barriereLue.ok) return erreur('FORME_INVALIDE', barriereLue.erreur, 400)
    const barriere = barriereLue.valeur
    if (barriere.manquants.length) {
      return erreur('BARRIERE_INCOMPLETE', `sièges sans section : ${barriere.manquants.join(', ')}`, 409)
    }
    const empreinteEvents = jsonCanonique(barriere.evenements)

    // 4. Préparation identique au repli local : élargir, normaliser, migrer,
    // fusionner, rejouer les actions partagées, puis appliquer la config.
    let draft: any
    try {
      const copie = structuredClone(canonicaliserJson(reference.state))
      copie.config = canonicaliserJson(config)
      elargirEtat(copie)
      normaliserEtat(copie)
      migrerEtat(copie)
      normaliserEtat(copie)
      draft = fusionnerSections(copie, barriere.sections)
      const erreursRejeu = rejouerEvenementsPartages(draft, barriere.partages)
      if (!Array.isArray(erreursRejeu)) {
        return erreur('MOTEUR_INCOMPATIBLE', 'le bundle doit renvoyer les erreurs de rejeu ; régénérez _engine.mjs', 500)
      }
      if (erreursRejeu.length) {
        return erreur('REJEU_IMPOSSIBLE', erreursRejeu.join(' ; '), 409)
      }
      appliquerConfigMondiale(draft, config)
    } catch (e) {
      return erreur('FORME_INVALIDE', `préparation impossible : ${messageErreur(e)}`, 400)
    }

    // 5. Le moteur doit produire exactement tour + 1.
    try { runTurn(draft) } catch (e) {
      return erreur('MOTEUR_EN_ECHEC', messageErreur(e), 500)
    }
    if (draft.turn !== tour + 1) {
      return erreur('TOUR_INCOHERENT', `runTurn a produit ${String(draft.turn)} au lieu de ${tour + 1}`, 500)
    }
    let statePublication: any
    let empreintePublication: string
    try {
      statePublication = canonicaliserJson(etatReseau(draft))
      empreintePublication = jsonCanonique(statePublication)
    } catch (e) {
      return erreur('FORME_INVALIDE', `état publié non JSON strict : ${messageErreur(e)}`, 400)
    }

    // 6. Anti-course : si la file a changé pendant le calcul, ne pas publier
    // un tour qui l'ignorerait. Cela réduit la fenêtre sans prétendre remplacer
    // une transaction serializable ; aucune purge automatique n'est faite.
    const { data: eventsRecents, error: errEventsRecents } = await sb.from('cp_events')
      .select(COLONNES_EVENTS).eq('salon', salon).eq('tour', tour)
    if (errEventsRecents) return erreur('LECTURE_EVENTS_REFUSEE', messageErreur(errEventsRecents), statutErreur(errEventsRecents))
    const barriereRecentLue = analyserBarriereServeur(eventsRecents, salon, tour, reference.attendus)
    if (!barriereRecentLue.ok
      || jsonCanonique(barriereRecentLue.valeur.evenements) !== empreinteEvents
      || barriereRecentLue.valeur.manquants.length) {
      return erreur('EVENEMENTS_MODIFIES', 'la file a changé pendant la résolution ; relire et recommencer', 409)
    }

    // 7. CAS sur tour_publie, relecture exacte. Ne surtout pas réécrire
    // sections:{} : les événements append-only sont la seule barrière.
    const { data: pub, error: errPub } = await sb.from('parties_chasse_peche')
      .update({
        state: statePublication,
        turn_done: tour,
        tour_publie: draft.turn,
        updated_by: 'server',
        updated_at: new Date().toISOString(),
      })
      .eq('id', salon).eq('tour_publie', reference.tourPublie)
      .select(COLONNES_REFERENCE)
    if (errPub) return erreur('PUBLICATION_REFUSEE', messageErreur(errPub), statutErreur(errPub))
    if (!Array.isArray(pub)) return erreur('PUBLICATION_INCERTAINE', 'relecture CAS null ou non tableau', 500)

    if (pub.length === 0) {
      const { data: actuelle, error: errActuelle } = await sb.from('parties_chasse_peche')
        .select(COLONNES_REFERENCE).eq('id', salon).maybeSingle()
      if (errActuelle) return erreur('PUBLICATION_INCERTAINE', messageErreur(errActuelle), statutErreur(errActuelle))
      const actuelleLue = validerReferenceServeur(actuelle, salon)
      if (!actuelleLue.ok) return erreur('PUBLICATION_INCERTAINE', actuelleLue.erreur, 500)
      const memePublication = actuelleLue.valeur.state.turn === draft.turn
        && actuelleLue.valeur.tourPublie === draft.turn
        && jsonCanonique(etatReseau(actuelleLue.valeur.state)) === empreintePublication
      return memePublication
        ? json({ ok: true, dejaPublie: true, tour: draft.turn })
        : erreur('CONFLIT_CAS', 'tour_publie a changé et le brouillon ne correspond pas à la référence', 409)
    }
    if (pub.length !== 1) return erreur('PUBLICATION_INCERTAINE', 'plusieurs lignes modifiées', 500)
    const pubLue = validerReferenceServeur(pub[0], salon)
    if (!pubLue.ok) return erreur('PUBLICATION_INCERTAINE', pubLue.erreur, 500)
    if (pubLue.valeur.state.turn !== draft.turn || pubLue.valeur.tourPublie !== draft.turn
      || jsonCanonique(etatReseau(pubLue.valeur.state)) !== empreintePublication) {
      return erreur('PUBLICATION_INCERTAINE', 'ligne relue différente du brouillon', 500)
    }

    // 8. AUCUNE suppression de cp_events ici. Une action arrivée pendant la
    // résolution ne doit jamais être effacée. Purge manuelle documentée dans
    // schema-v2.sql, uniquement après vérification du tour résolu.
    return json({ ok: true, dejaPublie: false, tour: draft.turn })
  } catch (e) {
    return erreur('ERREUR_INTERNE', messageErreur(e), 500)
  }
})
