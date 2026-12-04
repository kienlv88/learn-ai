-- ==========================================================
-- Teacher Settings: Private Gemini API Key Storage & Safe RPCs
-- ==========================================================

create table if not exists private.teacher_secrets (
  teacher_id uuid primary key references public.users(id) on delete cascade,
  gemini_api_key text not null default '',
  updated_at timestamptz not null default now()
);

-- Helper: save or clear the signed-in teacher's Gemini API key
create or replace function private.save_teacher_gemini_key_internal(
  p_api_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_clean text;
  v_masked text;
  v_updated timestamptz;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Chưa xác thực người dùng.';
  end if;

  select u.role into v_role
  from public.users u
  where u.id = v_uid;

  if v_role is distinct from 'teacher' then
    raise exception 'Chỉ tài khoản Giáo viên mới có quyền cấu hình API Key.';
  end if;

  v_clean := trim(coalesce(p_api_key, ''));
  v_updated := now();

  insert into private.teacher_secrets (teacher_id, gemini_api_key, updated_at)
  values (v_uid, v_clean, v_updated)
  on conflict (teacher_id) do update
    set gemini_api_key = excluded.gemini_api_key,
        updated_at = excluded.updated_at;

  if length(v_clean) >= 10 then
    v_masked := left(v_clean, 6) || '••••••••' || right(v_clean, 4);
  elsif length(v_clean) > 0 then
    v_masked := '••••••••';
  else
    v_masked := '';
  end if;

  return jsonb_build_object(
    'has_key', length(v_clean) > 0,
    'masked_key', v_masked,
    'updated_at', v_updated
  );
end;
$$;

-- Helper: return masked API key status for the signed-in teacher (never returns raw key)
create or replace function private.get_teacher_gemini_key_status_internal()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_key text;
  v_masked text;
  v_updated timestamptz;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    return jsonb_build_object('has_key', false, 'masked_key', '', 'updated_at', null);
  end if;

  select u.role into v_role
  from public.users u
  where u.id = v_uid;

  if v_role is distinct from 'teacher' then
    return jsonb_build_object('has_key', false, 'masked_key', '', 'updated_at', null);
  end if;

  select ts.gemini_api_key, ts.updated_at
  into v_key, v_updated
  from private.teacher_secrets ts
  where ts.teacher_id = v_uid;

  v_key := coalesce(v_key, '');
  if length(v_key) >= 10 then
    v_masked := left(v_key, 6) || '••••••••' || right(v_key, 4);
  elsif length(v_key) > 0 then
    v_masked := '••••••••';
  else
    v_masked := '';
  end if;

  return jsonb_build_object(
    'has_key', length(v_key) > 0,
    'masked_key', v_masked,
    'updated_at', v_updated
  );
end;
$$;

-- Helper: server-verified internal lookup for AI question generation, grading & analytics
create or replace function private.get_teacher_gemini_key_for_engine_internal(
  p_engine_secret text,
  p_teacher_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expected_secret text;
  v_key text;
begin
  select sc.value into v_expected_secret
  from private.system_config sc
  where sc.key = 'grading_secret';

  if p_engine_secret is distinct from v_expected_secret then
    raise exception 'Không có quyền truy xuất cấu hình API nội bộ.';
  end if;

  select ts.gemini_api_key into v_key
  from private.teacher_secrets ts
  where ts.teacher_id = p_teacher_id;

  return coalesce(v_key, '');
end;
$$;

-- Thin SECURITY INVOKER public wrappers (compliant with Supabase Security Advisor)
create or replace function public.save_teacher_gemini_key(p_api_key text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.save_teacher_gemini_key_internal(p_api_key);
$$;

create or replace function public.get_teacher_gemini_key_status()
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.get_teacher_gemini_key_status_internal();
$$;

create or replace function public.get_teacher_gemini_key_for_engine(
  p_engine_secret text,
  p_teacher_id uuid
)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.get_teacher_gemini_key_for_engine_internal(p_engine_secret, p_teacher_id);
$$;

grant execute on function private.save_teacher_gemini_key_internal(text) to authenticated, service_role;
grant execute on function private.get_teacher_gemini_key_status_internal() to authenticated, service_role;
grant execute on function private.get_teacher_gemini_key_for_engine_internal(text, uuid) to authenticated, service_role;

grant execute on function public.save_teacher_gemini_key(text) to authenticated, service_role;
grant execute on function public.get_teacher_gemini_key_status() to authenticated, service_role;
grant execute on function public.get_teacher_gemini_key_for_engine(text, uuid) to authenticated, service_role;
