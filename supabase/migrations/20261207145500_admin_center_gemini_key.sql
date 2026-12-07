-- ==========================================================
-- Center-Wide Gemini API Key Managed by Admin
-- Teachers automatically inherit this key without configuring it
-- ==========================================================

-- 1. Save or clear center-wide Gemini API Key (Admin only)
create or replace function private.admin_save_center_gemini_key_internal(
  p_engine_secret text,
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
  v_expected_secret text;
  v_clean text;
  v_masked text;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Chưa xác thực người dùng.';
  end if;

  select sc.value into v_expected_secret
  from private.system_config sc
  where sc.key = 'grading_secret';

  if p_engine_secret is distinct from v_expected_secret then
    raise exception 'Không có quyền thực thi thao tác quản trị.';
  end if;

  select u.role into v_role from public.users u where u.id = v_uid;
  if v_role is distinct from 'admin' then
    raise exception 'Chỉ Quản trị viên (Admin) mới có quyền cấu hình API Key chung của trung tâm.';
  end if;

  v_clean := trim(coalesce(p_api_key, ''));

  insert into private.system_config (key, value)
  values ('center_gemini_api_key', v_clean)
  on conflict (key) do update
    set value = excluded.value;

  if length(v_clean) >= 10 then
    v_masked := left(v_clean, 6) || '••••••••' || right(v_clean, 4);
  elsif length(v_clean) > 0 then
    v_masked := '••••••••';
  else
    v_masked := '';
  end if;

  return jsonb_build_object(
    'has_key', length(v_clean) > 0,
    'masked_key', v_masked
  );
end;
$$;

-- 2. Get masked center-wide Gemini API Key status (Admin only)
create or replace function private.admin_get_center_gemini_key_status_internal(
  p_engine_secret text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_expected_secret text;
  v_key text;
  v_masked text;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    return jsonb_build_object('has_key', false, 'masked_key', '');
  end if;

  select sc.value into v_expected_secret
  from private.system_config sc
  where sc.key = 'grading_secret';

  if p_engine_secret is distinct from v_expected_secret then
    return jsonb_build_object('has_key', false, 'masked_key', '');
  end if;

  select u.role into v_role from public.users u where u.id = v_uid;
  if v_role is distinct from 'admin' then
    return jsonb_build_object('has_key', false, 'masked_key', '');
  end if;

  select sc.value into v_key
  from private.system_config sc
  where sc.key = 'center_gemini_api_key';

  v_key := trim(coalesce(v_key, ''));
  if length(v_key) >= 10 then
    v_masked := left(v_key, 6) || '••••••••' || right(v_key, 4);
  elsif length(v_key) > 0 then
    v_masked := '••••••••';
  else
    v_masked := '';
  end if;

  return jsonb_build_object(
    'has_key', length(v_key) > 0,
    'masked_key', v_masked
  );
end;
$$;

-- 3. Update AI engine key lookup: prioritize Center-wide Admin key, fallback to legacy per-teacher key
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
  v_center_key text;
  v_teacher_key text;
begin
  select sc.value into v_expected_secret
  from private.system_config sc
  where sc.key = 'grading_secret';

  if p_engine_secret is distinct from v_expected_secret then
    raise exception 'Không có quyền truy xuất cấu hình API nội bộ.';
  end if;

  select sc.value into v_center_key
  from private.system_config sc
  where sc.key = 'center_gemini_api_key';

  if length(trim(coalesce(v_center_key, ''))) > 0 then
    return trim(v_center_key);
  end if;

  if p_teacher_id is not null then
    select ts.gemini_api_key into v_teacher_key
    from private.teacher_secrets ts
    where ts.teacher_id = p_teacher_id;
  end if;

  return trim(coalesce(v_teacher_key, ''));
end;
$$;

-- 4. Public SECURITY INVOKER wrappers
create or replace function public.admin_save_center_gemini_key(
  p_engine_secret text,
  p_api_key text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.admin_save_center_gemini_key_internal(p_engine_secret, p_api_key);
$$;

create or replace function public.admin_get_center_gemini_key_status(
  p_engine_secret text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.admin_get_center_gemini_key_status_internal(p_engine_secret);
$$;

grant execute on function private.admin_save_center_gemini_key_internal(text, text) to authenticated, service_role;
grant execute on function private.admin_get_center_gemini_key_status_internal(text) to authenticated, service_role;
grant execute on function public.admin_save_center_gemini_key(text, text) to authenticated, service_role;
grant execute on function public.admin_get_center_gemini_key_status(text) to authenticated, service_role;
