-- Lenlis schema. All app data is read/written through the Next.js server
-- (Replicache push/pull) using a direct Postgres connection, so RLS is enabled
-- with no policies: the public Data API can't touch these tables.

create extension if not exists "pgcrypto";

-- Every row that Replicache syncs carries a monotonically increasing `version`
-- (global sequence), bumped on each insert/update. Pull diffs use it.
create sequence public.replicache_version_seq;

create function public.bump_version() returns trigger
language plpgsql as $$
begin
  new.version := nextval('public.replicache_version_seq');
  return new;
end $$;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  email text not null,
  version bigint not null default 0,
  created_at timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));

-- ----------------------------------------------------------------- folders
create table public.folders (
  id uuid primary key,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid references public.folders (id) on delete cascade,
  name text not null,
  sort_key text collate "C" not null default 'a0',
  deleted boolean not null default false,
  version bigint not null default 0,
  created_at timestamptz not null default now()
);
create index folders_owner_idx on public.folders (owner_id);

-- ------------------------------------------------------------------- lists
create table public.lists (
  id uuid primary key,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  folder_id uuid references public.folders (id) on delete set null,
  title text not null default '',
  is_private boolean not null default false,      -- lists are public by default
  show_checkboxes boolean not null default true,
  sort_key text collate "C" not null default 'a0',
  deleted boolean not null default false,
  version bigint not null default 0,
  created_at timestamptz not null default now()
);
create index lists_owner_idx on public.lists (owner_id);

-- ----------------------------------------------------------------- members
create table public.list_members (
  list_id uuid not null references public.lists (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  permission text not null check (permission in ('read', 'edit')),
  deleted boolean not null default false,
  version bigint not null default 0,
  primary key (list_id, user_id)
);
create index list_members_user_idx on public.list_members (user_id);

-- Invites for people who don't have an account yet. Converted to memberships
-- when a profile with a matching email is created.
create table public.list_invites (
  list_id uuid not null references public.lists (id) on delete cascade,
  email text not null,
  permission text not null check (permission in ('read', 'edit')),
  invited_by uuid references public.profiles (id) on delete set null,
  deleted boolean not null default false,
  version bigint not null default 0,
  primary key (list_id, email)
);

-- ------------------------------------------------------------------- items
create table public.items (
  id uuid primary key,
  list_id uuid not null references public.lists (id) on delete cascade,
  text text not null default '',
  checked boolean not null default false,
  sort_key text collate "C" not null default 'a0',
  deleted boolean not null default false,
  version bigint not null default 0,
  created_at timestamptz not null default now()
);
create index items_list_idx on public.items (list_id);

-- --------------------------------------------------------- replicache state
create table public.replicache_client_groups (
  id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  cvr_version integer not null default 0
);

create table public.replicache_clients (
  id text primary key,
  client_group_id text not null references public.replicache_client_groups (id) on delete cascade,
  last_mutation_id integer not null default 0
);
create index replicache_clients_group_idx on public.replicache_clients (client_group_id);

-- Client View Records: what each client group has been sent, so pull can diff.
create table public.replicache_cvr (
  id text primary key,
  client_group_id text not null references public.replicache_client_groups (id) on delete cascade,
  "order" integer not null,
  entries jsonb not null,          -- { "<key>": <version> }
  client_mutations jsonb not null, -- { "<clientID>": <lastMutationID> }
  created_at timestamptz not null default now()
);
create index replicache_cvr_group_idx on public.replicache_cvr (client_group_id, "order");

-- Lists a user can see: their own plus lists shared with them.
create function public.visible_list_ids(uid uuid) returns setof uuid
language sql stable as $$
  select l.id from public.lists l where not l.deleted and l.owner_id = uid
  union
  select m.list_id from public.list_members m
  join public.lists l on l.id = m.list_id and not l.deleted
  where m.user_id = uid and not m.deleted
$$;

-- ---------------------------------------------------------------- triggers
create trigger profiles_version before insert or update on public.profiles
  for each row execute function public.bump_version();
create trigger folders_version before insert or update on public.folders
  for each row execute function public.bump_version();
create trigger lists_version before insert or update on public.lists
  for each row execute function public.bump_version();
create trigger list_members_version before insert or update on public.list_members
  for each row execute function public.bump_version();
create trigger list_invites_version before insert or update on public.list_invites
  for each row execute function public.bump_version();
create trigger items_version before insert or update on public.items
  for each row execute function public.bump_version();

-- Create a profile for every new auth user and turn pending invites into memberships.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, email)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'name', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(new.email, '@', 1)
    ),
    new.email
  );

  insert into public.list_members (list_id, user_id, permission)
  select i.list_id, new.id, i.permission
  from public.list_invites i
  join public.lists l on l.id = i.list_id and not l.deleted
  where lower(i.email) = lower(new.email) and not i.deleted
  on conflict (list_id, user_id) do nothing;

  delete from public.list_invites where lower(email) = lower(new.email);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- security
alter table public.profiles enable row level security;
alter table public.folders enable row level security;
alter table public.lists enable row level security;
alter table public.list_members enable row level security;
alter table public.list_invites enable row level security;
alter table public.items enable row level security;
alter table public.replicache_client_groups enable row level security;
alter table public.replicache_clients enable row level security;
alter table public.replicache_cvr enable row level security;
