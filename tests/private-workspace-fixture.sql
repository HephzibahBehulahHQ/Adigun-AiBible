create role anon;
create role authenticated;
create schema auth;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean not null default false);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
insert into auth.users values('11111111-1111-4111-8111-111111111111',now()),('22222222-2222-4222-8222-222222222222',now());
insert into auth.sessions values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111',null),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222',null);
do $$declare prefix text;ns text;begin
 foreach prefix in array array['adigunaibible','adigunaibible_preview'] loop
  ns:=prefix||'_private';execute format('create schema %I',ns);
  execute format('create table %I.verified_sessions(session_id uuid,user_id uuid,expires_at timestamptz)',ns);
  execute format('insert into %I.verified_sessions select id,user_id,now()+interval ''1 hour'' from auth.sessions',ns);
  execute format('create function %I.has_verified_session() returns boolean language sql stable security definer as $body$select false$body$',ns);
 end loop;
end$$;
create function pg_temp.assert(value boolean,message text) returns void language plpgsql as $$begin if value is not true then raise exception 'Assertion failed: %',message;end if;end$$;
