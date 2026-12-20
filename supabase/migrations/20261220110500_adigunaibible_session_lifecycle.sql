-- Additive proposal only. Existing account/password/OTP setup is not replayed.
begin;
do $migration$
declare prefix text;ns text;
begin
 foreach prefix in array array['adigunaibible','adigunaibible_preview'] loop
  ns:=prefix||'_private';if to_regclass(format('%I.verified_sessions',ns)) is null then continue;end if;
  execute format($definition$create or replace function %I.has_verified_session() returns boolean language sql stable security definer set search_path='' as $body$
   select auth.uid() is not null and auth.jwt()->>'is_anonymous' is distinct from 'true'
    and case when jsonb_typeof(auth.jwt()->'exp')='number' then (auth.jwt()->>'exp')::numeric>extract(epoch from statement_timestamp()) else false end
    and exists(select 1 from %I.verified_sessions verified join auth.sessions provider on provider.id=verified.session_id and provider.user_id=verified.user_id join auth.users person on person.id=verified.user_id where verified.user_id=auth.uid() and verified.session_id::text=auth.jwt()->>'session_id' and verified.expires_at>statement_timestamp() and (provider.not_after is null or provider.not_after>statement_timestamp()) and person.email_confirmed_at is not null)
   $body$$definition$,ns,ns);
  execute format($definition$create function public.%I() returns boolean language plpgsql volatile security definer set search_path='' as $body$
   begin delete from %I.verified_sessions where user_id=auth.uid() and session_id::text=auth.jwt()->>'session_id';return found;end
   $body$$definition$,prefix||'_revoke_product_session',ns);
  execute format('revoke execute on function public.%I() from public,anon,authenticated',prefix||'_revoke_product_session');
  execute format('grant execute on function public.%I() to authenticated',prefix||'_revoke_product_session');
 end loop;
end$migration$;
commit;
