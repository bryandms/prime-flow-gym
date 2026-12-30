create schema gym;

create table gym.routines (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  name text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

alter table gym.routines enable row level security;

grant usage on schema gym to authenticated;
grant select, insert on gym.routines to authenticated;

create policy "Read own routines" on gym.routines
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Add own routines" on gym.routines
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
