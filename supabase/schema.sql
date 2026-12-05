-- Interview Cockpit database. Safe to run again on an existing database.
-- Roles: a person can be an interviewer, an admin, or both (docs/roles-plan.md).
-- The rules below are enforced by the database itself, not only by the screens.

-- ---------- tables ----------

create table if not exists public.allowed_users (
  email text primary key,
  display_name text not null,
  is_admin boolean not null default false,
  is_interviewer boolean not null default true
);
alter table public.allowed_users add column if not exists is_admin boolean not null default false;
alter table public.allowed_users add column if not exists is_interviewer boolean not null default true;

create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  content jsonb not null,             -- validated by src/lib/template.ts before every save
  source text not null default 'manual' check (source in ('builtin', 'manual', 'ai')),
  checked boolean not null default false,  -- AI templates must be reviewed before use
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rounds (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  template_id uuid references public.templates(id) on delete set null,
  template_snapshot jsonb not null,  -- frozen copy, so later template edits never change past scores
  created_by text,
  created_at timestamptz not null default now()
);

create table if not exists public.candidates (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds(id) on delete cascade,
  number int,                        -- interview number within the round
  name text not null,
  fields jsonb not null default '{}', -- see src/lib/candidate.ts
  assigned_to text,                  -- interviewer email
  created_at timestamptz not null default now()
);

create table if not exists public.interviews (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.candidates(id) on delete cascade,
  interviewer_email text not null,
  interviewer_name text not null,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'done')),
  ratings jsonb not null default '{}',
  stage_notes jsonb not null default '{}',
  notes text not null default '',
  task_ids jsonb not null default '[]',
  current_stage int not null default 0,  -- shown live on the admin Overview
  total numeric,
  proceed boolean,
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (candidate_id, interviewer_email)
);
alter table public.interviews add column if not exists current_stage int not null default 0;

-- Append-only record of every change. Written only by the trigger below; nobody can edit or delete it.
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,        -- insert / update / delete
  table_name text not null,
  row_id text,
  round_id uuid,               -- for filtering by round
  details jsonb not null default '{}'
);
create index if not exists audit_log_at on public.audit_log (at desc);

-- ---------- upgrades from the first version ----------

-- Old databases: template_id was NOT NULL with no ON DELETE, so a used template could never be deleted.
alter table public.rounds alter column template_id drop not null;
alter table public.rounds drop constraint if exists rounds_template_id_fkey;
alter table public.rounds add constraint rounds_template_id_fkey foreign key (template_id) references public.templates(id) on delete set null;

-- Old databases: the ready-made template could be added more than once (two pages loading at once).
delete from public.templates t
where t.source = 'builtin'
  and exists (select 1 from public.templates o where o.source = 'builtin' and o.created_at < t.created_at)
  and not exists (select 1 from public.rounds r where r.template_id = t.id);
create unique index if not exists templates_one_builtin on public.templates ((source)) where source = 'builtin';

-- Old databases: is_owner becomes is_admin.
drop policy if exists "read team" on public.allowed_users;
drop policy if exists "owner manages team" on public.allowed_users;
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'allowed_users' and column_name = 'is_owner') then
    update public.allowed_users set is_admin = true where is_owner;
    alter table public.allowed_users drop column is_owner;
  end if;
end $$;
drop function if exists public.is_owner();

-- ---------- who is signed in ----------

create or replace function public.my_email() returns text
language sql stable set search_path = '' as $$ select lower(auth.jwt() ->> 'email') $$;

create or replace function public.is_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.allowed_users where email = public.my_email());
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.allowed_users where email = public.my_email() and is_admin);
$$;

create or replace function public.is_interviewer() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.allowed_users where email = public.my_email() and is_interviewer);
$$;

-- True when I have finished my own interview of this candidate. Security definer, because a policy on
-- interviews cannot query interviews itself (infinite recursion).
create or replace function public.i_finished(cand uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.interviews where candidate_id = cand and interviewer_email = public.my_email() and status = 'done');
$$;

-- ---------- row level security ----------

alter table public.allowed_users enable row level security;
alter table public.templates enable row level security;
alter table public.rounds enable row level security;
alter table public.candidates enable row level security;
alter table public.interviews enable row level security;
alter table public.audit_log enable row level security;

-- Remove every old policy, then create the current set.
do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public'
    and tablename in ('allowed_users', 'templates', 'rounds', 'candidates', 'interviews', 'audit_log') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Team: everyone on it can see it. Admins add and change people, but never their own row,
-- so nobody can remove themselves or take away their own admin tick.
create policy team_read on public.allowed_users for select using (public.is_allowed());
create policy team_add on public.allowed_users for insert with check (public.is_admin());
create policy team_change on public.allowed_users for update using (public.is_admin() and email <> public.my_email()) with check (public.is_admin());
create policy team_remove on public.allowed_users for delete using (public.is_admin() and email <> public.my_email());

-- Templates: everyone reads; admins write; the ready-made one cannot be deleted.
create policy tpl_read on public.templates for select using (public.is_allowed());
create policy tpl_add on public.templates for insert with check (public.is_admin());
create policy tpl_change on public.templates for update using (public.is_admin()) with check (public.is_admin());
create policy tpl_remove on public.templates for delete using (public.is_admin() and source <> 'builtin');

-- Rounds: everyone reads and creates; only admins change or delete.
create policy rnd_read on public.rounds for select using (public.is_allowed());
create policy rnd_add on public.rounds for insert with check (public.is_allowed());
create policy rnd_change on public.rounds for update using (public.is_admin()) with check (public.is_admin());
create policy rnd_remove on public.rounds for delete using (public.is_admin());

-- Candidates: everyone reads, adds and edits; only admins delete.
create policy cand_read on public.candidates for select using (public.is_allowed());
create policy cand_add on public.candidates for insert with check (public.is_allowed());
create policy cand_change on public.candidates for update using (public.is_allowed()) with check (public.is_allowed());
create policy cand_remove on public.candidates for delete using (public.is_admin());

-- Interviews: I see my own; another interviewer's scores only after I finished mine (fair panel);
-- admins see all. Only the person who conducted an interview can change it. Only admins delete.
create policy iv_read on public.interviews for select using (
  public.is_admin() or interviewer_email = public.my_email() or (public.is_allowed() and status = 'done' and public.i_finished(candidate_id)));
create policy iv_add on public.interviews for insert with check (public.is_interviewer() and interviewer_email = public.my_email());
create policy iv_change on public.interviews for update using (interviewer_email = public.my_email() and public.is_interviewer())
  with check (interviewer_email = public.my_email());
create policy iv_remove on public.interviews for delete using (public.is_admin());

-- Audit log: admins read. No insert/update/delete policy, so the API can never write or change it.
create policy audit_read on public.audit_log for select using (public.is_admin());

-- ---------- audit trigger ----------

create or replace function public.audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  d jsonb := '{}';
  k text;
  rid uuid;
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if k <> 'updated_at' and (o -> k) is distinct from (n -> k) then
        d := d || jsonb_build_object(k, jsonb_build_object('from', o -> k, 'to', n -> k));
      end if;
    end loop;
    -- Note typing and stage moves during a running interview are not logged one by one; after it is done they are.
    if tg_table_name = 'interviews' and n ->> 'status' <> 'done' and (d - 'notes' - 'stage_notes' - 'current_stage') = '{}' then return null; end if;
    if d = '{}' then return null; end if;
  else
    d := r;
  end if;
  -- Template bodies are large; record that they changed, not the whole text.
  if d ? 'content' then d := (d - 'content') || '{"content": "(template text changed)"}'; end if;
  if d ? 'template_snapshot' then d := (d - 'template_snapshot') || '{"template_snapshot": "(frozen template copy)"}'; end if;

  rid := case tg_table_name
    when 'rounds' then (r ->> 'id')::uuid
    when 'candidates' then (r ->> 'round_id')::uuid
    when 'interviews' then (select round_id from public.candidates where id = (r ->> 'candidate_id')::uuid)
  end;
  insert into public.audit_log (actor, action, table_name, row_id, round_id, details)
  values (coalesce(public.my_email(), 'system'), lower(tg_op), tg_table_name, coalesce(r ->> 'id', r ->> 'email'), rid, d);
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['allowed_users', 'templates', 'rounds', 'candidates', 'interviews'] loop
    execute format('drop trigger if exists audit on public.%I', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit()', t);
  end loop;
end $$;

-- ---------- API access ----------
-- Only signed-in users (never anon); the policies above still decide which rows.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.allowed_users, public.templates, public.rounds, public.candidates, public.interviews to authenticated;
grant select on public.audit_log to authenticated;
revoke insert, update, delete, truncate on public.audit_log from authenticated, anon;
revoke all on public.allowed_users, public.templates, public.rounds, public.candidates, public.interviews, public.audit_log from anon;
-- Signed-in users need these for the policies above; visitors who are not signed in never do.
revoke execute on function public.my_email(), public.is_allowed(), public.is_admin(), public.is_interviewer(), public.i_finished(uuid) from public, anon;
grant execute on function public.my_email(), public.is_allowed(), public.is_admin(), public.is_interviewer(), public.i_finished(uuid) to authenticated;
revoke execute on function public.audit() from public, anon, authenticated;

-- ---------- live updates for the admin Overview ----------
do $$ declare t text; begin
  foreach t in array array['rounds', 'candidates', 'interviews'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- first admin ----------
-- Put YOUR sign-in email here before running this file. You can add the rest of the team from the Team page.
insert into public.allowed_users (email, display_name, is_admin, is_interviewer)
values ('you@example.com', 'Your Name', true, true)
on conflict (email) do update set is_admin = true;
