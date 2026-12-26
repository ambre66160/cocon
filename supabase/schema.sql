-- Cocon : base de données personnelle (PostgreSQL, Supabase).
-- À coller en entier dans Supabase > SQL Editor, puis « Run ». Peut être relancé sans risque : rien n'est effacé.
--
-- Chaque ligne appartient à un compte (user_id) et n'est visible que par lui.
-- « maj » est l'heure de dernière modification, posée par la base : elle sert à n'envoyer que les nouveautés.

begin;

-- ---------- Tables ----------
create table if not exists public.profils (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null default 'profil' check (id = 'profil'),
  nom text not null default '', theme text not null default 'clair',
  sport numeric not null default 150,     -- minutes visées par semaine
  livres numeric not null default 12,     -- livres visés par an
  eau numeric not null default 8,         -- verres visés par jour
  sommeil numeric not null default 8,     -- heures visées par nuit
  budget numeric not null default 0,      -- euros par mois
  fige boolean not null default false,    -- chambre en pause
  perso text not null default '',         -- allure du mini-moi : peau-coupe-cheveux-tenue-lunettes
  maj timestamptz not null default now(), primary key (user_id, id));
alter table public.profils add column if not exists perso text not null default ''; -- base créée avant le mini-moi

create table if not exists public.habitudes (
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  nom text not null, domaine text not null, moment text not null,
  jours integer[] not null default '{0,1,2,3,4,5,6}',  -- 0 = lundi
  creee date, maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.coches (  -- une ligne = une habitude faite un jour donné
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  jour date not null, habitude text not null,
  maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.taches (
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  titre text not null, date date, important boolean not null default false, faite date,
  maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.objectifs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  titre text not null, domaine text not null, date date, pourquoi text not null default '',
  maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.etapes (
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  objectif text not null, titre text not null, faite boolean not null default false,
  maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.seances (
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  date date not null, type text not null, minutes numeric not null, note text not null default '',
  maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.livres (
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  titre text not null, auteur text not null default '', pages integer not null, page integer not null default 0,
  statut text not null, note integer not null default 0, avis text not null default '', fini date,
  couverture text not null default '',   -- nom de l'image dans le stockage « couvertures »
  maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.lectures (  -- pages lues par livre et par jour
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  livre text not null, date date not null, pages numeric not null,
  maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.jours (  -- le journal ; id = la date
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  jour date not null, humeur integer not null default 0, sommeil numeric not null default 0, eau integer not null default 0,
  note text not null default '', merci text not null default '',
  maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.operations (
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  date date not null, nom text not null, type text not null, categorie text not null, montant numeric not null,
  maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.categories (  -- catégories de dépense ajoutées, et budget mensuel de chacune
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  nom text not null, budget numeric not null default 0,  -- 0 = pas de budget
  maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.inspirations (  -- le mood board
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  type text not null, texte text not null default '',
  image text not null default '',        -- nom de l'image dans le stockage « couvertures »
  ratio numeric not null default 1,      -- largeur / hauteur
  couleur text not null default '',
  maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.focus (  -- sessions de Pomodoro terminées
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  date date not null, minutes numeric not null,
  maj timestamptz not null default now(), primary key (user_id, id));

create table if not exists public.rdvs (  -- les rendez-vous du calendrier
  user_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null,
  titre text not null, date date not null,
  debut text not null default '',        -- HH:MM ; vide = toute la journée
  duree numeric not null default 60,     -- minutes
  couleur text not null default 'bleu',  -- nom de teinte ou #rrvvbb
  lieu text not null default '', note text not null default '',
  maj timestamptz not null default now(), primary key (user_id, id));

-- Trace des lignes supprimées, pour que les autres appareils les retirent aussi.
create table if not exists public.suppressions (
  user_id uuid not null, nom_table text not null, id text not null,
  maj timestamptz not null default now(), primary key (user_id, nom_table, id));

-- ---------- Heure de modification et trace des suppressions ----------
create or replace function public.cocon_maj() returns trigger language plpgsql set search_path = '' as $$
begin
  new.maj := clock_timestamp();
  if tg_op = 'INSERT' then
    delete from public.suppressions s where s.user_id = new.user_id and s.nom_table = tg_table_name and s.id = new.id;
  end if;
  return new;
end $$;

create or replace function public.cocon_suppression() returns trigger language plpgsql set search_path = '' as $$
begin
  insert into public.suppressions as s (user_id, nom_table, id, maj) values (old.user_id, tg_table_name, old.id, clock_timestamp())
    on conflict (user_id, nom_table, id) do update set maj = excluded.maj;
  return null;
end $$;

-- ---------- Accès : chacun ne voit et ne modifie que ses lignes ----------
do $$
declare t text;
begin
  foreach t in array array['profils','habitudes','coches','taches','objectifs','etapes','seances','livres','lectures','jours','operations','categories','inspirations','focus','rdvs','suppressions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "chacun ses lignes" on public.%I', t);
    execute format('create policy "chacun ses lignes" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create index if not exists %I on public.%I (user_id, maj)', t || '_maj', t);
    if t <> 'suppressions' then
      execute format('drop trigger if exists cocon_maj on public.%I', t);
      execute format('create trigger cocon_maj before insert or update on public.%I for each row execute function public.cocon_maj()', t);
      execute format('drop trigger if exists cocon_suppression on public.%I', t);
      execute format('create trigger cocon_suppression after delete on public.%I for each row execute function public.cocon_suppression()', t);
    end if;
  end loop;
end $$;

-- ---------- Tout ce qui a changé depuis une date, en un seul appel ----------
create or replace function public.changements(depuis timestamptz default null)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare t text; lignes jsonb; resultat jsonb := '{}';
begin
  foreach t in array array['profils','habitudes','coches','taches','objectifs','etapes','seances','livres','lectures','jours','operations','categories','inspirations','focus','rdvs','suppressions'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x) - ''user_id'' - ''maj'' order by x.id), ''[]'') from public.%I x where x.user_id = (select auth.uid()) and ($1 is null or x.maj > $1)', t)
      into lignes using depuis;
    resultat := resultat || jsonb_build_object(t, lignes);
  end loop;
  return jsonb_build_object('heure', now(), 'tables', resultat);
end $$;
revoke all on function public.changements(timestamptz) from public, anon;
grant execute on function public.changements(timestamptz) to authenticated;

-- ---------- Images (couvertures et mood board) : stockage privé, un dossier par compte ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('couvertures', 'couvertures', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "cocon : chacun ses couvertures" on storage.objects;
create policy "cocon : chacun ses couvertures" on storage.objects for all to authenticated
  using (bucket_id = 'couvertures' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'couvertures' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
