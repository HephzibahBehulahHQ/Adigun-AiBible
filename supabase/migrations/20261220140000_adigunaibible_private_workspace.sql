-- Additive proposal. Apply centrally only after exact-source and isolation review.
begin;
do $migration$
declare prefix text;ns text;
begin
 foreach prefix in array array['adigunaibible','adigunaibible_preview'] loop
  ns:=prefix||'_private';
  if to_regclass(format('%I.verified_sessions',ns)) is null then raise exception 'Product account baseline missing';end if;
  execute format($definition$create or replace function %I.has_verified_session() returns boolean language sql stable security definer set search_path='' as $body$
   select auth.uid() is not null and auth.jwt()->>'is_anonymous' is distinct from 'true'
    and case when jsonb_typeof(auth.jwt()->'exp')='number' then (auth.jwt()->>'exp')::numeric>extract(epoch from statement_timestamp()) else false end
    and exists(select 1 from %I.verified_sessions verified join auth.sessions provider on provider.id=verified.session_id and provider.user_id=verified.user_id join auth.users person on person.id=verified.user_id where verified.user_id=auth.uid() and verified.session_id::text=auth.jwt()->>'session_id' and verified.expires_at>statement_timestamp() and (provider.not_after is null or provider.not_after>statement_timestamp()) and person.email_confirmed_at is not null and person.is_anonymous is false)
   $body$$definition$,ns,ns);
  execute format($definition$create table %I.profiles(
   owner_id uuid primary key references auth.users(id) on delete cascade,
   display_name text not null default '' check(length(display_name)<=80),
   avatar_data text check(avatar_data is null or (length(avatar_data)<=180000 and avatar_data~'^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$')),
   updated_at timestamptz not null default statement_timestamp())$definition$,ns);
  execute format($definition$create table %I.projects(
   id uuid not null default gen_random_uuid(),owner_id uuid not null references auth.users(id) on delete cascade,
   title text not null check(length(btrim(title)) between 1 and 160 and title!~'[[:cntrl:]]'),
   document jsonb not null check((jsonb_typeof(document)='object' and document->>'format'='Adigun-AiBible/named-study' and document->'version'='1'::jsonb and jsonb_typeof(document->'study')='object' and octet_length(document::text)<=1000000) is true),
   revision bigint not null default 1 check(revision>0),updated_at timestamptz not null default statement_timestamp(),primary key(owner_id,id))$definition$,ns);
  execute format('alter table %I.profiles enable row level security',ns);
  execute format('alter table %I.projects enable row level security',ns);
  execute format('revoke all on table %I.profiles,%I.projects from public,anon,authenticated',ns,ns);
  execute format('create policy own_profile on %I.profiles for all to authenticated using(owner_id=auth.uid() and %I.has_verified_session()) with check(owner_id=auth.uid() and %I.has_verified_session())',ns,ns,ns);
  execute format('create policy own_project on %I.projects for all to authenticated using(owner_id=auth.uid() and %I.has_verified_session()) with check(owner_id=auth.uid() and %I.has_verified_session())',ns,ns,ns);
  execute format($definition$create function public.%I(operation text,project_id uuid default null,project_title text default null,project_document jsonb default null,expected_revision bigint default null,display_name text default null,avatar_data text default null)
   returns jsonb language plpgsql volatile security definer set search_path='' as $body$
   declare uid uuid:=auth.uid();record jsonb;changed bigint;
   begin
    if %I.has_verified_session() is not true then raise insufficient_privilege using message='Fresh product sign-in required';end if;
    if operation='status' then return jsonb_build_object('ready',true);end if;
    if operation='profile-get' then
     select to_jsonb(p)-'owner_id' into record from %I.profiles p where p.owner_id=uid;
     return jsonb_build_object('record',record);
    elsif operation='profile-put' then
     if display_name is null or length(display_name)>80 or display_name~'[[:cntrl:]]' then raise invalid_parameter_value;end if;
     insert into %I.profiles(owner_id,display_name,avatar_data) values(uid,btrim(display_name),avatar_data)
      on conflict(owner_id) do update set display_name=excluded.display_name,avatar_data=excluded.avatar_data,updated_at=statement_timestamp()
      returning to_jsonb(profiles)-'owner_id' into record;
     return jsonb_build_object('record',record);
    elsif operation='project-list' then
     select coalesce(jsonb_agg(to_jsonb(p) order by p.updated_at desc),'[]'::jsonb) into record from(select id,title,revision,updated_at from %I.projects where owner_id=uid order by updated_at desc limit 200)p;
     return jsonb_build_object('records',record);
    elsif operation='project-get' then
     select to_jsonb(p)-'owner_id' into record from %I.projects p where p.owner_id=uid and p.id=project_id;
    elsif operation='project-create' then
     perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
     if (select count(*) from %I.projects where owner_id=uid)>=200 then raise program_limit_exceeded using message='Project limit reached';end if;
     insert into %I.projects(owner_id,title,document) values(uid,project_title,project_document) returning to_jsonb(projects)-'owner_id' into record;
    elsif operation='project-update' then
     if expected_revision is null or expected_revision<1 then raise invalid_parameter_value;end if;
     update %I.projects p set title=project_title,document=project_document,revision=p.revision+1,updated_at=statement_timestamp() where p.owner_id=uid and p.id=project_id and p.revision=expected_revision returning to_jsonb(p)-'owner_id' into record;
     if record is null then return jsonb_build_object('error','revision-conflict');end if;
    elsif operation='project-delete' then
     if expected_revision is null or expected_revision<1 then raise invalid_parameter_value;end if;
     delete from %I.projects p where p.owner_id=uid and p.id=project_id and p.revision=expected_revision returning to_jsonb(p)-'owner_id' into record;
     if record is null and exists(select 1 from %I.projects p where p.owner_id=uid and p.id=project_id) then return jsonb_build_object('error','revision-conflict');end if;
    else raise invalid_parameter_value;end if;
    if record is null then return jsonb_build_object('error','not-found');end if;
    return jsonb_build_object('record',record);
   end $body$$definition$,prefix||'_private_workspace',ns,ns,ns,ns,ns,ns,ns,ns,ns,ns);
  execute format('revoke all on function public.%I(text,uuid,text,jsonb,bigint,text,text) from public,anon,authenticated',prefix||'_private_workspace');
  execute format('grant execute on function public.%I(text,uuid,text,jsonb,bigint,text,text) to authenticated',prefix||'_private_workspace');
 end loop;
end$migration$;
commit;
