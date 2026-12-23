-- Base de données de Service Rio (Neon, PostgreSQL 17).
-- À exécuter une fois sur une base où Neon Auth et la Data API sont activés.
--
-- Le navigateur interroge la base directement. Deux rôles existent :
--   anonymous      visiteur non connecté
--   authenticated  personne connectée, identifiée par public.me()
-- Aucun droit n'est accordé par défaut : tout ce qui est permis figure ici.

-- Identifiant de la personne connectée, ou NULL pour un visiteur.
-- Écrite sans $$ : les rôles du site n'ont pas accès au schéma « auth », et cette
-- forme résout auth.user_id() une fois pour toutes, à la création.
create function public.me() returns uuid
  language sql stable
  return nullif(auth.user_id(), 'anonymous')::uuid;

/* ---------- Comptes ---------- */

-- Fiche publique, visible de tous.
create table public.profiles (
  id uuid primary key default public.me() references neon_auth."user" (id) on delete cascade,
  is_business boolean not null default false,
  first_name text not null default '' check (length(first_name) <= 80),
  last_name text not null default '' check (length(last_name) <= 80),
  company_name text not null default '' check (length(company_name) <= 160),
  photo text check (photo like 'https://%'),
  activity_sector text not null default '' check (length(activity_sector) <= 160),
  company_description text not null default '' check (length(company_description) <= 2000),
  full_address text not null default '' check (length(full_address) <= 300),
  created_at timestamptz not null default now()
);

-- Coordonnées et données d'entreprise, visibles de leur seul propriétaire.
create table public.private_details (
  id uuid primary key default public.me() references neon_auth."user" (id) on delete cascade,
  phone text not null default '' check (length(phone) <= 40),
  registration_number text not null default '' check (length(registration_number) <= 80),
  representative_name text not null default '' check (length(representative_name) <= 160),
  representative_role text not null default '' check (length(representative_role) <= 160)
);

-- Les lignes sont ajoutées par la fonction « api » après vérification du paiement,
-- jamais par le navigateur.
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_type text not null check (plan_type in ('monthly', 'quarterly', 'yearly')),
  start_date timestamptz not null default now(),
  end_date timestamptz not null,
  paypal_order_id text not null unique,
  created_at timestamptz not null default now()
);
create index on public.subscriptions (user_id, end_date desc);

-- Un particulier publie librement ; une entreprise doit avoir un abonnement en cours.
create function public.can_publish() returns boolean
  language sql stable
  as $$
    select exists (
      select 1 from public.profiles p
      where p.id = public.me()
        and (not p.is_business or exists (
          select 1 from public.subscriptions s where s.user_id = p.id and s.end_date > now()))
    )
  $$;

/* ---------- Annonces ---------- */

create table public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.me() references public.profiles (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  type text not null check (length(type) between 1 and 80),
  sub_type text not null check (length(sub_type) between 1 and 80),
  price numeric(14, 2) not null default 0 check (price >= 0),
  description text not null check (length(description) between 1 and 5000),
  cities text[] not null check (cardinality(cities) between 1 and 40),
  media text[] not null default '{}' check (cardinality(media) <= 5),
  media_types text[] not null default '{}' check (cardinality(media_types) = cardinality(media)),
  contact_whatsapp text check (contact_whatsapp ~ '^\+[0-9]{8,15}$'),
  contact_email text check (length(contact_email) <= 200),
  likes_count integer not null default 0,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.products (created_at desc) where not is_deleted;
create index on public.products (type, sub_type, created_at desc) where not is_deleted;
create index on public.products (user_id, created_at desc);
create index on public.products using gin (cities);

create table public.likes (
  user_id uuid not null default public.me() references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
create index on public.likes (product_id);

-- Le total est public, mais pas la liste des personnes qui ont aimé.
create function public.count_likes() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
  begin
    if tg_op = 'INSERT' then
      update public.products set likes_count = likes_count + 1 where id = new.product_id;
    else
      update public.products set likes_count = likes_count - 1 where id = old.product_id;
    end if;
    return null;
  end $$;
create trigger count_likes after insert or delete on public.likes
  for each row execute function public.count_likes();

/* ---------- Messagerie ---------- */

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default public.me() references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  content text not null check (length(btrim(content)) between 1 and 2000),
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  check (sender_id <> receiver_id)
);
create index on public.messages (receiver_id, created_at desc);
create index on public.messages (sender_id, created_at desc);
create index on public.messages (receiver_id) where not is_read;

/* ---------- Avis ---------- */

create table public.seller_ratings (
  seller_id uuid not null references public.profiles (id) on delete cascade,
  rater_id uuid not null default public.me() references public.profiles (id) on delete cascade,
  rating_type text not null check (rating_type in ('like', 'dislike')),
  created_at timestamptz not null default now(),
  primary key (seller_id, rater_id),
  check (seller_id <> rater_id)
);

create table public.seller_reviews (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  reviewer_id uuid not null default public.me() references public.profiles (id) on delete cascade,
  content text not null check (length(btrim(content)) between 1 and 1000),
  created_at timestamptz not null default now(),
  unique (seller_id, reviewer_id),
  check (seller_id <> reviewer_id)
);

/* ---------- Formulaires publics : on écrit, personne ne lit depuis le site ---------- */

create table public.contact_messages (
  id bigint generated always as identity primary key,
  full_name text not null check (length(full_name) between 1 and 160),
  email text not null check (length(email) between 3 and 200),
  message text not null check (length(message) between 1 and 3000),
  created_at timestamptz not null default now()
);

create table public.newsletter_subscriptions (
  email text primary key check (email = lower(email) and email like '%_@_%' and length(email) <= 200),
  created_at timestamptz not null default now()
);

/* ---------- Droits ---------- */

alter table public.profiles enable row level security;
alter table public.private_details enable row level security;
alter table public.subscriptions enable row level security;
alter table public.products enable row level security;
alter table public.likes enable row level security;
alter table public.messages enable row level security;
alter table public.seller_ratings enable row level security;
alter table public.seller_reviews enable row level security;
alter table public.contact_messages enable row level security;
alter table public.newsletter_subscriptions enable row level security;

grant usage on schema public to anonymous, authenticated;

-- Lecture publique
grant select on public.profiles, public.products, public.seller_ratings, public.seller_reviews to anonymous, authenticated;
create policy "lecture publique" on public.profiles for select to anonymous, authenticated using (true);
create policy "annonces en ligne" on public.products for select to anonymous, authenticated using (not is_deleted);
create policy "lecture publique" on public.seller_ratings for select to anonymous, authenticated using (true);
create policy "lecture publique" on public.seller_reviews for select to anonymous, authenticated using (true);

-- Sa propre fiche. Le type de compte ne peut plus changer ensuite.
grant insert (id, is_business, first_name, last_name, company_name, photo, activity_sector, company_description, full_address) on public.profiles to authenticated;
grant update (first_name, last_name, company_name, photo, activity_sector, company_description, full_address) on public.profiles to authenticated;
create policy "créer sa fiche" on public.profiles for insert to authenticated with check (id = (select public.me()));
create policy "modifier sa fiche" on public.profiles for update to authenticated using (id = (select public.me())) with check (id = (select public.me()));

grant select, insert, update on public.private_details to authenticated;
create policy "ses données" on public.private_details for all to authenticated using (id = (select public.me())) with check (id = (select public.me()));

grant select on public.subscriptions to authenticated;
create policy "ses abonnements" on public.subscriptions for select to authenticated using (user_id = (select public.me()));

-- Ses annonces. Le compteur de favoris et la date ne sont pas modifiables.
grant insert (name, type, sub_type, price, description, cities, media, media_types, contact_whatsapp, contact_email) on public.products to authenticated;
grant update (name, type, sub_type, price, description, cities, media, media_types, contact_whatsapp, contact_email, is_deleted) on public.products to authenticated;
create policy "ses annonces" on public.products for select to authenticated using (user_id = (select public.me()));
create policy "publier" on public.products for insert to authenticated with check (user_id = (select public.me()) and (select public.can_publish()));
create policy "modifier ses annonces" on public.products for update to authenticated using (user_id = (select public.me())) with check (user_id = (select public.me()));

grant select, delete, insert (product_id) on public.likes to authenticated;
create policy "ses favoris" on public.likes for all to authenticated using (user_id = (select public.me())) with check (user_id = (select public.me()));

-- Un message n'est lisible que par ses deux correspondants ; seul le destinataire le marque comme lu.
grant select, insert (receiver_id, product_id, content), update (is_read) on public.messages to authenticated;
create policy "ses conversations" on public.messages for select to authenticated using ((select public.me()) in (sender_id, receiver_id));
create policy "écrire" on public.messages for insert to authenticated with check (sender_id = (select public.me()));
create policy "marquer comme lu" on public.messages for update to authenticated using (receiver_id = (select public.me())) with check (receiver_id = (select public.me()));

grant insert (seller_id, rating_type), update (seller_id, rating_type), delete on public.seller_ratings to authenticated;
create policy "sa note" on public.seller_ratings for insert to authenticated with check (rater_id = (select public.me()));
create policy "changer sa note" on public.seller_ratings for update to authenticated using (rater_id = (select public.me())) with check (rater_id = (select public.me()));
create policy "retirer sa note" on public.seller_ratings for delete to authenticated using (rater_id = (select public.me()));

grant insert (seller_id, content), delete on public.seller_reviews to authenticated;
create policy "donner son avis" on public.seller_reviews for insert to authenticated with check (reviewer_id = (select public.me()));
create policy "retirer son avis" on public.seller_reviews for delete to authenticated using (reviewer_id = (select public.me()));

grant insert (full_name, email, message) on public.contact_messages to anonymous, authenticated;
create policy "écrire" on public.contact_messages for insert to anonymous, authenticated with check (true);
grant insert (email) on public.newsletter_subscriptions to anonymous, authenticated;
create policy "s'inscrire" on public.newsletter_subscriptions for insert to anonymous, authenticated with check (true);
