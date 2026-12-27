// Barre de jeu : tour, saison, sauvegarde, erreurs et actions de partie.

import { useRef } from 'react'
import { useGame } from '../state/store'
import { Button } from './ui'

export function TurnBar() {
  const {
    state, mode, salon, saving, conflit, saveLocaleEchec, calculTour,
    nextTurn, exportState, importState, reset, barriere, forceNextTurn,
    monNumero, erreurMultijoueur, reessayerMultijoueur,
  } = useGame()
  const fileRef = useRef<HTMLInputElement>(null)

  if (!state || !Array.isArray(state.players)) return null

  const annee = 1 + (state.turn - 1) * 2
  const attendus = barriere.attendus.length
    ? barriere.attendus
    : state.players.map((p) => p.n)
  const joueursAttendus = state.players.filter((p) => attendus.includes(p.n))

  const download = () => {
    const blob = new Blob([exportState()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `chasse-et-peche-tour${state.turn}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="turnbar">
      <div className="turnbar-info">
        <strong>Tour {state.turn}</strong>
        <span className="muted">année de jeu {annee} · saison {state.saison} · graine {state.seed}</span>
        <span className="badge badge-info">
          {mode === 'supabase' ? `Multijoueur${salon ? ` · salon « ${salon} »` : ''}` : 'Local'}
        </span>
        {mode === 'supabase' && (
          <span className="badge badge-info" title="Siège verrouillé depuis la jointure de ce salon">
            👤 Vous êtes Joueur {monNumero}
          </span>
        )}
        {saving && <span className="muted">sauvegarde / synchronisation…</span>}
      </div>

      {calculTour && <div className="banner-info">⏳ Calcul du tour en cours…</div>}
      {conflit && (
        <div className="banner-warn">
          ⚠ Conflit ou référence distante adoptée : lisez le message multijoueur et exportez une copie si nécessaire.
        </div>
      )}
      {erreurMultijoueur && (
        <div className="banner-warn">
          ⚠ {erreurMultijoueur}{' '}
          {mode === 'supabase' && salon && (
            <Button
              onClick={() => { void reessayerMultijoueur() }}
              disabled={saving || calculTour}
              title="Renvoie uniquement l'outbox ou relance la résolution stricte après relecture"
            >
              ↻ Réessayer
            </Button>
          )}
        </div>
      )}
      {saveLocaleEchec && (
        <div className="banner-warn">
          ⚠ Sauvegarde locale impossible (quota ou stockage indisponible) — un rechargement peut perdre le tour en cours.{' '}
          <Button onClick={download} title="Exporter la partie en JSON (copie de secours)">⬇ Exporter maintenant</Button>
        </div>
      )}

      <div className="turnbar-actions">
        {mode === 'supabase' && barriere.prets.size > 0 && (
          <div className="banner-info" style={{ padding: '4px 12px' }}>
            ⏳ Fin de tour : {barriere.prets.size}/{attendus.length} siège(s) prêt(s)
            {' '}· {joueursAttendus.map((q) => `${barriere.prets.has(q.n) ? '✅' : '⏳'} J${q.n}${q.n === monNumero ? ' (vous)' : ''}`).join(' ')}
            {barriere.monTourPousse && ' — mutations verrouillées jusqu’à la résolution…'}
          </div>
        )}
        <Button
          tone="primary"
          onClick={nextTurn}
          disabled={calculTour || saving || (mode === 'supabase' && barriere.monTourPousse)}
        >
          {calculTour
            ? '⏳ Calcul…'
            : mode === 'supabase' && barriere.monTourPousse
              ? '⏳ En attente…'
              : '▶ Tour suivant'}
        </Button>
        {mode === 'supabase' && barriere.monTourPousse && (
          <Button
            title="Relance la même résolution stricte : les sièges absents ne sont jamais ignorés"
            disabled={calculTour || saving}
            onClick={() => {
              if (window.confirm('Relancer la résolution stricte ? Tous les sièges de la référence doivent avoir une section valide ; « Forcer » ne contourne pas la barrière.')) forceNextTurn()
            }}
          >
            ⏭ Forcer / relancer
          </Button>
        )}
        <Button onClick={download} title="Exporter la partie en JSON">⬇ Export</Button>
        <Button
          onClick={() => fileRef.current?.click()}
          disabled={mode === 'supabase'}
          title={mode === 'supabase' ? 'Import global interdit dans un salon' : 'Importer une partie JSON'}
        >
          ⬆ Import
        </Button>
        <Button
          tone="danger"
          title="Effacer la sauvegarde locale et, après confirmation, toutes les files d’envoi de ce navigateur ; les salons distants ne sont pas supprimés"
          onClick={() => {
            if (window.confirm('Effacer la sauvegarde locale et TOUTES les files d’envoi locales de ce navigateur, y compris celles des autres salons ? Les salons distants restent intacts et rejoignables.')) reset()
          }}
        >
          ✕
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (!f) return
            const reader = new FileReader()
            reader.onload = () => importState(String(reader.result))
            reader.readAsText(f)
            e.target.value = ''
          }}
        />
      </div>
    </div>
  )
}
