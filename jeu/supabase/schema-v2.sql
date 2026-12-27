-- ══════════════════════════════════════════════════════════════════
-- CHASSE & PÊCHE — protocole multijoueur v2 durci (revue 2026-12-27)
--
-- Ordre de déploiement :
--   1. Fenêtre de maintenance : arrêter les anciens clients et la Edge
--      Function et sauvegarder. Sur un nouveau projet, exécuter d'abord
--      schema.sql, puis CE fichier (lui-même transactionnel). Ses verrous
--      bloquent les écritures pendant les précontrôles et les index.
--   2. Régénérer _engine.mjs (node scripts/build-function.mjs), puis
--      déployer resoudre-tour/index.ts AVEC validation.ts.
--   3. Déployer enfin le client web et rouvrir les écritures. Ne pas
--      inverser SQL, bundle/Edge et client.
--
-- Ce script est une PROPOSITION relue, non exécutée par la revue.
-- Il conserve les policies RLS historiques à l'identique : leur retrait
-- ou restriction demande un arbitrage séparé. Le nouveau client n'utilise
-- plus UPDATE/DELETE sur cp_events et ne purge plus automatiquement.
-- ══════════════════════════════════════════════════════════════════

begin;

-- 1. Événements append-only côté client, idempotents par cle_client.
create table if not exists public.cp_events (
  id         bigint generated always as identity primary key,
  salon      text not null,
  tour       int not null,
  joueur     int not null,
  type       text not null,
  payload    jsonb not null default '{}'::jsonb,
  cle_client text,
  cree_le    timestamptz not null default now()
);

-- ACCESS SHARE (lectures) reste possible ; ROW EXCLUSIVE (INSERT/UPDATE/
-- DELETE) est bloqué jusqu'au COMMIT. À utiliser pendant la maintenance.
lock table public.cp_events in share row exclusive mode;
lock table public.parties_chasse_peche in share row exclusive mode;

alter table public.cp_events add column if not exists cle_client text;

-- Les lignes legacy restent traçables. Aucun doublon n'est fusionné ou
-- supprimé silencieusement : les précontrôles plus bas bloquent la migration.
update public.cp_events
set cle_client = 'legacy:' || id::text
where cle_client is null or btrim(cle_client) = '';

create index if not exists cp_events_salon_tour
  on public.cp_events (salon, tour);

-- RLS HISTORIQUE CONSERVÉE (aucun changement d'authentification/RLS dans
-- cette revue). Les policies UPDATE et DELETE ci-dessous ne sont plus appelées
-- par le client ; les retirer serait un changement de sécurité à arbitrer.
alter table public.cp_events enable row level security;
drop policy if exists "cp_events lecture" on public.cp_events;
create policy "cp_events lecture"
  on public.cp_events for select to anon using (true);
drop policy if exists "cp_events ecriture" on public.cp_events;
create policy "cp_events ecriture"
  on public.cp_events for insert to anon with check (true);
-- Présente dans le schema-v2 historique : la restituer aussi sur un nouveau
-- projet évite que cette révision change silencieusement la sémantique RLS.
drop policy if exists "cp_events maj" on public.cp_events;
create policy "cp_events maj"
  on public.cp_events for update to anon
  using (true) with check (true);
drop policy if exists "cp_events suppression" on public.cp_events;
create policy "cp_events suppression"
  on public.cp_events for delete to anon using (true);

-- Realtime : diffuser les événements du tour (signal léger).
do $$
begin
  begin
    alter publication supabase_realtime add table public.cp_events;
  exception
    when duplicate_object then null;
  end;
end $$;

-- 2. Précontrôles AVANT tout index unique. En cas d'exception, corriger
-- manuellement les doublons après export ; ne pas relancer en force.
do $$
begin
  if exists (
    select 1 from public.cp_events
    where type = 'section'
    group by salon, tour, joueur
    having count(*) > 1
  ) then
    raise exception 'cp_events : sections dupliquées (salon,tour,joueur) ; migration bloquée';
  end if;
  if exists (
    select 1 from public.cp_events
    group by salon, cle_client
    having count(*) > 1
  ) then
    raise exception 'cp_events : cle_client dupliquée dans un salon ; migration bloquée';
  end if;
  if exists (
    select 1 from public.cp_events
    where cle_client is null or btrim(cle_client) = '' or length(cle_client) > 256
  ) then
    raise exception 'cp_events : cle_client absente ou invalide ; migration bloquée';
  end if;
end $$;

alter table public.cp_events alter column cle_client set not null;

-- L'ancien index incluait type et interdisait donc plusieurs actions du
-- même type par joueur/tour. Il est remplacé par deux contraintes précises.
drop index if exists public.cp_events_section_unique;
drop index if exists public.cp_events_cle_client_unique;
create unique index public.cp_events_section_unique
  on public.cp_events (salon, tour, joueur)
  where type = 'section';
create unique index public.cp_events_cle_client_unique
  on public.cp_events (salon, cle_client);

-- Les lectures strictes exigent une valeur updated_by non vide. Ce backfill ne touche
-- qu'aux métadonnées legacy nulles/vides, jamais à l'état de jeu.
update public.parties_chasse_peche
set updated_by = 'legacy:' || id
where updated_by is null or btrim(updated_by) = '';

do $$
begin
  if exists (
    select 1 from public.parties_chasse_peche where updated_at is null
  ) then
    raise exception 'parties_chasse_peche : updated_at null ; migration bloquée';
  end if;
end $$;

-- 3. Version de référence et contrôle de tour_publie.
-- ADD COLUMN reste NULLABLE et SANS défaut : sur une installation ancienne,
-- un défaut 0 transformerait tous les salons existants en faux tours initiaux
-- avant même les précontrôles. NULL reste ainsi distinct d'un vrai 0.
alter table public.parties_chasse_peche
  add column if not exists tour_publie int;

-- BACKFILL MANUEL CONTRÔLÉ, uniquement après export et vérification que le
-- state est bien le DERNIER TOUR RÉSOLU du salon (jamais un état de mutations
-- v1). Si la migration signale un tour_publie null, exécuter cette étape seule
-- pour CE salon, avec le même tour vérifié dans les deux littéraux, la relire,
-- puis relancer le présent script. Ne jamais remplacer par un UPDATE global :
-- alter table public.parties_chasse_peche
--   add column if not exists tour_publie int;
-- update public.parties_chasse_peche
-- set tour_publie = <TOUR_VÉRIFIÉ>
-- where id = '<SALON_VÉRIFIÉ>' and tour_publie is null
--   and state->>'turn' = '<MÊME_TOUR_VÉRIFIÉ>';

update public.parties_chasse_peche
set tour_publie = 0
where id = '__config__' and tour_publie is null;

-- On refuse les états impossibles à caster au lieu de laisser une erreur
-- de cast au milieu de la migration. La ligne __config__ est exclue.
do $$
begin
  if exists (
    select 1 from public.parties_chasse_peche
    where id <> '__config__'
      and (
        state is null
        or jsonb_typeof(state) <> 'object'
        or state->>'turn' is null
        or state->>'turn' !~ '^[1-9][0-9]*$'
      )
  ) then
    raise exception 'parties_chasse_peche : state.turn absent ou invalide ; backfill bloqué';
  end if;
end $$;

-- Le précontrôle précédent garantit le format ; ce second contrôle évite un
-- dépassement de la plage INTEGER lors des casts des blocs suivants.
do $$
begin
  if exists (
    select 1 from public.parties_chasse_peche
    where id <> '__config__'
      and (state->>'turn')::numeric > 2147483647
  ) then
    raise exception 'parties_chasse_peche : state.turn hors plage INTEGER ; migration bloquée';
  end if;
end $$;

-- Seul le tour initial est initialisable automatiquement. Tout autre NULL
-- exige le backfill manuel vérifié documenté ci-dessus.
update public.parties_chasse_peche
set tour_publie = 0
where id <> '__config__' and tour_publie is null
  and (state->>'turn')::int = 1;

do $$
begin
  if exists (
    select 1 from public.parties_chasse_peche
    where id <> '__config__' and tour_publie is null
  ) then
    raise exception 'parties_chasse_peche : tour_publie null hors tour initial ; backfill manuel vérifié requis (voir commentaires), migration bloquée';
  end if;
end $$;

alter table public.parties_chasse_peche
  alter column tour_publie set default 0;
alter table public.parties_chasse_peche
  alter column tour_publie set not null;

-- Un état au tour > 1 avec tour_publie = 0 est AMBIGU : il peut provenir
-- d'un ancien flux qui publiait les mutations avant la résolution. Ne pas le
-- marquer arbitrairement comme résolu : export et arbitrage manuel requis.
do $$
begin
  if exists (
    select 1 from public.parties_chasse_peche
    where id <> '__config__'
      and tour_publie = 0
      and (state->>'turn')::int > 1
  ) then
    raise exception 'tour_publie = 0 sur un état au tour > 1 : vérifier manuellement avant de le corriger';
  end if;
end $$;

do $$
declare
  ligne record;
begin
  for ligne in
    select id, tour_publie, (state->>'turn')::int as tour
    from public.parties_chasse_peche
    where id <> '__config__'
  loop
    if ligne.tour_publie < 0
      or (ligne.tour = 1 and ligne.tour_publie <> 0)
      or (ligne.tour > 1 and ligne.tour_publie <> ligne.tour) then
      raise exception 'tour_publie incohérent pour le salon % (tour %, tour_publie %)',
        ligne.id, ligne.tour, ligne.tour_publie;
    end if;
  end loop;
end $$;

-- 4. Garde SQL : création initiale, résolution tour + 1, anti-rollback et
-- coherence state.turn/tour_publie. Surtout, un UPDATE qui réécrit state sans
-- avancer le tour est refusé : le CAS sur tour_publie seul ne le détecterait pas.
-- __config__ ne porte pas de state.turn et reste exclue de cette garde.
create or replace function public.garde_tour_publie()
returns trigger language plpgsql as $$
declare
  nouveau_tour int;
  ancien_tour int;
begin
  if new.id = '__config__' then
    return new;
  end if;
  if new.tour_publie is null or new.tour_publie < 0 then
    raise exception 'tour_publie absent ou négatif pour le salon %', new.id;
  end if;
  if new.state is null or jsonb_typeof(new.state) <> 'object'
    or new.state->>'turn' is null or new.state->>'turn' !~ '^[1-9][0-9]*$' then
    raise exception 'state.turn absent ou invalide pour le salon %', new.id;
  end if;
  if (new.state->>'turn')::numeric > 2147483647 then
    raise exception 'state.turn hors plage INTEGER pour le salon %', new.id;
  end if;
  nouveau_tour := (new.state->>'turn')::int;
  if (nouveau_tour = 1 and new.tour_publie <> 0)
    or (nouveau_tour > 1 and new.tour_publie <> nouveau_tour) then
    raise exception 'coherence interdite : state.turn % / tour_publie % pour %',
      nouveau_tour, new.tour_publie, new.id;
  end if;

  if TG_OP = 'INSERT' then
    if nouveau_tour <> 1 or new.tour_publie <> 0 then
      raise exception 'création interdite hors du tour initial pour le salon %', new.id;
    end if;
    return new;
  end if;

  if new.tour_publie < old.tour_publie then
    raise exception 'rollback interdit : tour_publie ne peut pas decroitre (% -> %)',
      old.tour_publie, new.tour_publie;
  end if;
  if old.state is null or jsonb_typeof(old.state) <> 'object'
    or old.state->>'turn' is null or old.state->>'turn' !~ '^[1-9][0-9]*$' then
    raise exception 'ancienne référence invalide pour le salon %', new.id;
  end if;
  if (old.state->>'turn')::numeric > 2147483647 then
    raise exception 'ancienne référence hors plage INTEGER pour le salon %', new.id;
  end if;
  ancien_tour := (old.state->>'turn')::int;

  -- Les changements de updated_at/updated_by/turn_done sont libres tant que
  -- state et tour_publie ne changent pas. Toute évolution de référence doit
  -- être EXACTEMENT la résolution du tour suivant, jamais un saut ou un même
  -- tour réécrit. Cela ferme le trou du CAS sur la seule colonne tour_publie.
  if new.state is distinct from old.state
    or new.tour_publie is distinct from old.tour_publie then
    if nouveau_tour <> ancien_tour + 1 or new.tour_publie <> nouveau_tour then
      raise exception 'seule une résolution tour + 1 est autorisée pour le salon % (% -> %)',
        new.id, ancien_tour, nouveau_tour;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists garde_tour_publie on public.parties_chasse_peche;
create trigger garde_tour_publie
  before insert or update on public.parties_chasse_peche
  for each row execute function public.garde_tour_publie();

-- 5. Les anciens verrous consultatifs PostgREST sont inopérants et restent
-- retirés. Le CAS .eq('tour_publie', valeur_lue) + relecture fait foi.
drop function if exists public.cp_advisory_lock(text);
drop function if exists public.cp_advisory_unlock(text);

commit;

-- 6. PURGE MANUELLE UNIQUEMENT — aucune purge dans la Edge Function.
-- Après avoir vérifié que le tour est résolu et que plus aucun client ne
-- peut écrire dessus, remplacer les deux littéraux puis exécuter dans le
-- SQL Editor. La condition de jointure refuse tout tour courant/futur.
--
-- begin;
-- select id, state->>'turn' as tour, tour_publie
-- from public.parties_chasse_peche
-- where id = '<SALON>' for update;
-- delete from public.cp_events e
-- using public.parties_chasse_peche p
-- where e.salon = p.id
--   and e.salon = '<SALON>'
--   and e.tour = <TOUR_RESOLU>
--   and p.tour_publie > e.tour
--   and (p.state->>'turn')::int = p.tour_publie;
-- commit;
--
-- Ne jamais purger tous les événements d'un salon sans ce contrôle : une
-- action arrivée pendant une résolution ne doit pas être effacée.
