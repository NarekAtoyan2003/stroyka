-- Стройка: сервер для команды (Supabase / PostgreSQL).
-- Запускается один раз в разделе SQL Editor проекта. Повторный запуск безопасен: данные не трогает, функции обновляет.
-- Таблицы закрыты от прямого доступа. Приложение ходит только через функции rm_*, которые сами проверяют, кто пришёл.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.rm_users (
  id uuid primary key default gen_random_uuid(),
  login text not null unique,
  name text not null,
  pass text not null,
  role text not null default 'pending' check (role in ('owner', 'member', 'pending', 'blocked')),
  created_at timestamptz not null default now(),
  last_seen timestamptz
);
create table if not exists public.rm_sessions (
  token_hash text primary key,
  user_id uuid not null references public.rm_users (id) on delete cascade,
  device text,
  created_at timestamptz not null default now(),
  last_used timestamptz not null default now()
);
create table if not exists public.rm_docs (
  path text primary key,
  col text not null,
  d jsonb not null,
  ts bigint not null default 0,
  by_id uuid,
  by_name text,
  at timestamptz not null default now()
);
create index if not exists rm_docs_col on public.rm_docs (col);
create table if not exists public.rm_trash (
  id bigserial primary key,
  path text not null, d jsonb not null, ts bigint,
  by_id uuid, by_name text, at timestamptz not null default now()
);
create table if not exists public.rm_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id uuid, user_name text,
  path text not null, obj text, obj_name text,
  op text not null, name text,
  changed text[] not null default '{}',
  n int not null default 1
);
create index if not exists rm_log_obj on public.rm_log (obj, id desc);
create table if not exists public.rm_cfg (k text primary key, v jsonb not null);
create table if not exists public.rm_tries (login text not null, at timestamptz not null default now());
create index if not exists rm_tries_login on public.rm_tries (login, at);

alter table public.rm_users enable row level security;
alter table public.rm_sessions enable row level security;
alter table public.rm_docs enable row level security;
alter table public.rm_trash enable row level security;
alter table public.rm_log enable row level security;
alter table public.rm_cfg enable row level security;
alter table public.rm_tries enable row level security;

-- ---------- внутренние помощники ----------
create or replace function public.rm__hash(t text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(digest(t, 'sha256'), 'hex')
$$;

create or replace function public.rm__err(code text) returns jsonb
language sql immutable as $$ select jsonb_build_object('error', code) $$;

create or replace function public.rm__pub(u public.rm_users) returns jsonb
language sql immutable as $$
  select jsonb_build_object('id', u.id, 'name', u.name, 'login', u.login, 'role', u.role)
$$;

-- Кто пришёл с этим ключом устройства. Заодно отмечает, что человек был в сети.
create or replace function public.rm__user(p_token text) returns public.rm_users
language plpgsql security definer set search_path = public, extensions as $$
declare u public.rm_users; h text;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  h := rm__hash(p_token);
  select us.* into u from rm_sessions s join rm_users us on us.id = s.user_id where s.token_hash = h;
  if not found then return null; end if;
  if u.last_seen is null or u.last_seen < now() - interval '2 minutes' then
    update rm_users set last_seen = now() where id = u.id;
    update rm_sessions set last_used = now() where token_hash = h;
  end if;
  return u;
end $$;

create or replace function public.rm__session(p_user uuid, p_device text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare tok text;
begin
  tok := encode(gen_random_bytes(32), 'hex');
  insert into rm_sessions (token_hash, user_id, device) values (rm__hash(tok), p_user, left(coalesce(p_device, ''), 200));
  return tok;
end $$;

create or replace function public.rm__log(u public.rm_users, p_path text, p_op text, p_name text, p_changed text[]) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare o text; oname text; last public.rm_log;
begin
  if p_path like 'objects/%' then
    o := split_part(p_path, '/', 2);
    select d ->> 'name' into oname from rm_docs where path = 'objects/' || o;
    if oname is null and p_path = 'objects/' || o then oname := p_name; end if;
  end if;
  -- правки одного человека в одном месте подряд складываются в одну строку журнала
  if p_op = 'set' then
    select * into last from rm_log where path = p_path order by id desc limit 1;
    if found and last.op = 'set' and last.user_id = u.id and last.at > now() - interval '10 minutes' then
      update rm_log set at = now(), n = n + 1, name = coalesce(p_name, name), obj_name = coalesce(oname, obj_name),
        changed = (select coalesce(array_agg(distinct x order by x), '{}') from unnest(changed || coalesce(p_changed, '{}')) x)
      where id = last.id;
      return;
    end if;
  end if;
  insert into rm_log (user_id, user_name, path, obj, obj_name, op, name, changed)
  values (u.id, u.name, p_path, o, oname, p_op, p_name, coalesce(p_changed, '{}'));
end $$;

-- Что изменилось в документе: названия полей, для вложенных разделов ещё и подраздел (st.s04).
create or replace function public.rm__diff(a jsonb, b jsonb) returns text[]
language plpgsql immutable as $$
declare res text[] := '{}'; k text; va jsonb; vb jsonb; sub text; cnt int;
begin
  for k in select distinct key from (select key from jsonb_object_keys(coalesce(a, '{}')) key union all select key from jsonb_object_keys(coalesce(b, '{}')) key) q order by 1 loop
    if k in ('ts', 'cid', 'sum') then continue; end if;
    va := a -> k; vb := b -> k;
    if va is not distinct from vb then continue; end if;
    if jsonb_typeof(va) = 'object' and jsonb_typeof(vb) = 'object' then
      cnt := 0;
      for sub in select distinct key from (select key from jsonb_object_keys(va) key union all select key from jsonb_object_keys(vb) key) q order by 1 loop
        if (va -> sub) is distinct from (vb -> sub) then
          cnt := cnt + 1;
          if cnt <= 6 then res := res || (k || '.' || sub); end if;
        end if;
      end loop;
      if cnt > 6 then res := res || k; end if;
    else
      res := res || k;
    end if;
  end loop;
  return res;
end $$;

-- ---------- вход ----------
create or replace function public.rm_info() returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('ok', true, 'v', 1, 'owner', exists (select 1 from rm_users where role = 'owner'))
$$;

create or replace function public.rm_ping() returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('ok', true, 'docs', (select count(*) from rm_docs))
$$;

create or replace function public.rm_join(p_login text, p_name text, p_pass text, p_invite text default null, p_device text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare l text; nm text; has_owner boolean; inv text; r text; u public.rm_users; tok text;
begin
  l := lower(btrim(coalesce(p_login, '')));
  nm := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  if length(l) < 3 or length(l) > 40 or l ~ '\s' then return rm__err('bad_login'); end if;
  if length(nm) < 2 or length(nm) > 80 then return rm__err('bad_name'); end if;
  if p_pass is null or length(p_pass) < 6 or length(p_pass) > 200 then return rm__err('bad_pass'); end if;
  perform pg_advisory_xact_lock(74610011);
  has_owner := exists (select 1 from rm_users where role = 'owner');
  if has_owner then
    select v ->> 'code' into inv from rm_cfg where k = 'invite';
    if inv is null or p_invite is null or p_invite <> inv then return rm__err('need_invite'); end if;
    if coalesce((select (v ->> 'on')::boolean from rm_cfg where k = 'approve'), false) then r := 'pending'; else r := 'member'; end if;
  else
    r := 'owner';
    insert into rm_cfg (k, v) values ('invite', jsonb_build_object('code', encode(gen_random_bytes(9), 'hex'))) on conflict (k) do nothing;
  end if;
  if exists (select 1 from rm_users where login = l) then return rm__err('login_taken'); end if;
  insert into rm_users (login, name, pass, role, last_seen) values (l, nm, crypt(p_pass, gen_salt('bf', 8)), r, now()) returning * into u;
  tok := rm__session(u.id, p_device);
  perform rm__log(u, 'team/' || u.id, 'join', nm, array[r]);
  return jsonb_build_object('token', tok, 'user', rm__pub(u));
end $$;

create or replace function public.rm_login(p_login text, p_pass text, p_device text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare l text; u public.rm_users;
begin
  l := lower(btrim(coalesce(p_login, '')));
  delete from rm_tries where at < now() - interval '1 day';
  if (select count(*) from rm_tries where login = l and at > now() - interval '15 minutes') >= 8 then return rm__err('too_many'); end if;
  select * into u from rm_users where login = l;
  if not found or p_pass is null or u.pass <> crypt(p_pass, u.pass) then
    insert into rm_tries (login) values (l);
    return rm__err('bad_auth');
  end if;
  update rm_users set last_seen = now() where id = u.id;
  return jsonb_build_object('token', rm__session(u.id, p_device), 'user', rm__pub(u));
end $$;

create or replace function public.rm_me(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.rm_users;
begin
  u := rm__user(p_token);
  if u.id is null then return rm__err('auth'); end if;
  return jsonb_build_object('user', rm__pub(u));
end $$;

create or replace function public.rm_logout(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from rm_sessions where token_hash = rm__hash(coalesce(p_token, ''));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rm_pass(p_token text, p_old text, p_new text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.rm_users;
begin
  u := rm__user(p_token);
  if u.id is null then return rm__err('auth'); end if;
  if p_old is null or u.pass <> crypt(p_old, u.pass) then return rm__err('bad_auth'); end if;
  if p_new is null or length(p_new) < 6 or length(p_new) > 200 then return rm__err('bad_pass'); end if;
  update rm_users set pass = crypt(p_new, gen_salt('bf', 8)) where id = u.id;
  delete from rm_sessions where user_id = u.id and token_hash <> rm__hash(p_token);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- данные ----------
create or replace function public.rm_pull(p_token text, p_cols text[]) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.rm_users; res jsonb;
begin
  u := rm__user(p_token);
  if u.id is null then return rm__err('auth'); end if;
  if u.role not in ('owner', 'member') then return jsonb_build_object('error', 'role', 'role', u.role); end if;
  if p_cols is null or array_length(p_cols, 1) is null or array_length(p_cols, 1) > 60 then return rm__err('bad'); end if;
  select coalesce(jsonb_object_agg(c, coalesce(x.docs, '[]'::jsonb)), '{}'::jsonb) into res
  from unnest(p_cols) c
  left join lateral (
    select jsonb_agg(jsonb_build_object('id', substring(dd.path from '[^/]+$'), 'd', dd.d, 'by', dd.by_name, 'at', floor(extract(epoch from dd.at) * 1000))) as docs
    from rm_docs dd where dd.col = c
  ) x on true;
  return jsonb_build_object('ok', true, 'now', floor(extract(epoch from now()) * 1000), 'cols', res);
end $$;

create or replace function public.rm_push(p_token text, p_docs jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.rm_users; it jsonb; p text; d jsonb; t bigint; old public.rm_docs; res jsonb := '{}'; ch text[]; nm text;
begin
  u := rm__user(p_token);
  if u.id is null then return rm__err('auth'); end if;
  if u.role not in ('owner', 'member') then return jsonb_build_object('error', 'role', 'role', u.role); end if;
  if p_docs is null or jsonb_typeof(p_docs) <> 'array' or jsonb_array_length(p_docs) > 100 then return rm__err('bad'); end if;
  for it in select * from jsonb_array_elements(p_docs) loop
    p := it ->> 'path'; d := it -> 'd';
    if p is null or d is null or jsonb_typeof(d) <> 'object'
      or p !~ '^(objects/[a-z0-9]{1,24}(/(rooms|parts)/[a-z0-9_-]{1,24})?|settings/[a-z0-9]{1,24})$'
      or length(d::text) > 600000 then
      res := res || jsonb_build_object(coalesce(p, '?'), 'bad'); continue;
    end if;
    t := coalesce(nullif(d ->> 'ts', '')::numeric::bigint, 0);
    select * into old from rm_docs where path = p for update;
    if found then
      if old.ts > t then res := res || jsonb_build_object(p, 'stale'); continue; end if;
      ch := rm__diff(old.d, d);
      update rm_docs set d = it -> 'd', ts = t, by_id = u.id, by_name = u.name, at = now() where path = p;
      if array_length(ch, 1) is not null then
        nm := d ->> 'name';
        perform rm__log(u, p, 'set', nm, ch);
      end if;
    else
      insert into rm_docs (path, col, d, ts, by_id, by_name) values (p, regexp_replace(p, '/[^/]+$', ''), d, t, u.id, u.name);
      perform rm__log(u, p, 'add', d ->> 'name', '{}');
    end if;
    res := res || jsonb_build_object(p, 'ok');
  end loop;
  return jsonb_build_object('ok', true, 'res', res);
end $$;

create or replace function public.rm_delete(p_token text, p_paths text[]) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.rm_users; p text; old public.rm_docs; res jsonb := '{}';
begin
  u := rm__user(p_token);
  if u.id is null then return rm__err('auth'); end if;
  if u.role not in ('owner', 'member') then return jsonb_build_object('error', 'role', 'role', u.role); end if;
  if p_paths is null or coalesce(array_length(p_paths, 1), 0) > 200 then return rm__err('bad'); end if;
  foreach p in array p_paths loop
    -- объект целиком удаляет только руководитель
    if p ~ '^objects/[a-z0-9]+$' and u.role <> 'owner' then res := res || jsonb_build_object(p, 'forbidden'); continue; end if;
    select * into old from rm_docs where path = p for update;
    if found then
      insert into rm_trash (path, d, ts, by_id, by_name) values (old.path, old.d, old.ts, u.id, u.name);
      perform rm__log(u, p, 'del', old.d ->> 'name', '{}');
      delete from rm_docs where path = p;
    end if;
    res := res || jsonb_build_object(p, 'ok');
  end loop;
  return jsonb_build_object('ok', true, 'res', res);
end $$;

-- ---------- журнал и команда ----------
create or replace function public.rm_history(p_token text, p_limit int default 60, p_before bigint default null, p_obj text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.rm_users; res jsonb;
begin
  u := rm__user(p_token);
  if u.id is null then return rm__err('auth'); end if;
  if u.role not in ('owner', 'member') then return jsonb_build_object('error', 'role', 'role', u.role); end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.id desc), '[]'::jsonb) into res from (
    select l.id, floor(extract(epoch from l.at) * 1000) as at, l.user_id as uid, l.user_name as who, l.path, l.obj, l.obj_name as oname, l.op, l.name, l.changed, l.n
    from rm_log l
    where (p_before is null or l.id < p_before) and (p_obj is null or l.obj = p_obj)
    order by l.id desc limit least(greatest(coalesce(p_limit, 60), 1), 200)
  ) q;
  return jsonb_build_object('ok', true, 'items', res);
end $$;

create or replace function public.rm_team(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.rm_users; res jsonb;
begin
  u := rm__user(p_token);
  if u.id is null then return rm__err('auth'); end if;
  if u.role not in ('owner', 'member') then return jsonb_build_object('error', 'role', 'role', u.role); end if;
  if u.role = 'owner' then
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'login', x.login, 'role', x.role,
      'created', floor(extract(epoch from x.created_at) * 1000), 'seen', floor(extract(epoch from x.last_seen) * 1000)) order by x.created_at), '[]'::jsonb)
    into res from rm_users x;
    return jsonb_build_object('ok', true, 'me', rm__pub(u), 'users', res,
      'invite', (select v ->> 'code' from rm_cfg where k = 'invite'),
      'approve', coalesce((select (v ->> 'on')::boolean from rm_cfg where k = 'approve'), false));
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'role', x.role) order by x.created_at), '[]'::jsonb)
  into res from rm_users x where x.role in ('owner', 'member');
  return jsonb_build_object('ok', true, 'me', rm__pub(u), 'users', res);
end $$;

create or replace function public.rm_set_role(p_token text, p_user uuid, p_role text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.rm_users; t public.rm_users;
begin
  u := rm__user(p_token);
  if u.id is null then return rm__err('auth'); end if;
  if u.role <> 'owner' then return rm__err('forbidden'); end if;
  if p_role not in ('member', 'blocked') or p_user = u.id then return rm__err('bad'); end if;
  select * into t from rm_users where id = p_user;
  if not found or t.role = 'owner' then return rm__err('bad'); end if;
  update rm_users set role = p_role where id = p_user;
  if p_role = 'blocked' then delete from rm_sessions where user_id = p_user; end if;
  perform rm__log(u, 'team/' || p_user, 'role', t.name, array[p_role]);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rm_reset_pass(p_token text, p_user uuid, p_new text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.rm_users; t public.rm_users;
begin
  u := rm__user(p_token);
  if u.id is null then return rm__err('auth'); end if;
  if u.role <> 'owner' then return rm__err('forbidden'); end if;
  if p_new is null or length(p_new) < 6 or length(p_new) > 200 then return rm__err('bad_pass'); end if;
  select * into t from rm_users where id = p_user;
  if not found or t.role = 'owner' then return rm__err('bad'); end if;
  update rm_users set pass = crypt(p_new, gen_salt('bf', 8)) where id = p_user;
  delete from rm_sessions where user_id = p_user;
  delete from rm_tries where login = t.login;
  perform rm__log(u, 'team/' || p_user, 'pass', t.name, '{}');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rm_team_cfg(p_token text, p_approve boolean default null, p_new_invite boolean default false) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.rm_users;
begin
  u := rm__user(p_token);
  if u.id is null then return rm__err('auth'); end if;
  if u.role <> 'owner' then return rm__err('forbidden'); end if;
  if p_approve is not null then
    insert into rm_cfg (k, v) values ('approve', jsonb_build_object('on', p_approve)) on conflict (k) do update set v = excluded.v;
  end if;
  if coalesce(p_new_invite, false) then
    insert into rm_cfg (k, v) values ('invite', jsonb_build_object('code', encode(gen_random_bytes(9), 'hex'))) on conflict (k) do update set v = excluded.v;
  end if;
  return jsonb_build_object('ok', true, 'invite', (select v ->> 'code' from rm_cfg where k = 'invite'),
    'approve', coalesce((select (v ->> 'on')::boolean from rm_cfg where k = 'approve'), false));
end $$;

-- ---------- права: снаружи видны только функции rm_*, без внутренних rm__* ----------
do $$
declare f record;
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.rm_users, public.rm_sessions, public.rm_docs, public.rm_trash, public.rm_log, public.rm_cfg, public.rm_tries from anon, authenticated;
    for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'rm\_%' loop
      execute format('revoke all on function %s from public, anon, authenticated', f.sig);
      if f.proname not like 'rm\_\_%' then execute format('grant execute on function %s to anon, authenticated', f.sig); end if;
    end loop;
  end if;
end $$;

notify pgrst, 'reload schema';
