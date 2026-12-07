-- ==========================================================
-- Zero-Rate-Limit Self-Registration RPC for Teacher & Student
-- Strictly enforces unique email across all roles and never allows 'admin'
-- ==========================================================

create or replace function private.self_register_account_internal(
  p_engine_secret text,
  p_full_name text,
  p_email text,
  p_password text,
  p_role text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expected_secret text;
  v_clean_email text;
  v_clean_name text;
  v_clean_role text;
  v_existing_id uuid;
  v_existing_role text;
  v_new_id uuid;
begin
  select sc.value into v_expected_secret
  from private.system_config sc
  where sc.key = 'grading_secret';

  if p_engine_secret is distinct from v_expected_secret then
    raise exception 'Không có quyền thực thi đăng ký tự động.';
  end if;

  v_clean_name := trim(coalesce(p_full_name, ''));
  v_clean_email := lower(trim(coalesce(p_email, '')));
  v_clean_role := trim(coalesce(p_role, ''));

  if length(v_clean_name) < 2 then
    raise exception 'Họ và tên phải có ít nhất 2 ký tự.';
  end if;

  if position('@' in v_clean_email) < 2 then
    raise exception 'Địa chỉ email không hợp lệ.';
  end if;

  if length(coalesce(p_password, '')) < 6 then
    raise exception 'Mật khẩu phải có ít nhất 6 ký tự.';
  end if;

  if v_clean_role not in ('teacher', 'student') then
    raise exception 'Chỉ được chọn vai trò Giáo viên hoặc Học sinh.';
  end if;

  select u.id into v_existing_id
  from auth.users u
  where lower(u.email) = v_clean_email
  limit 1;

  if v_existing_id is not null then
    select pu.role into v_existing_role
    from public.users pu
    where pu.id = v_existing_id;

    if v_existing_role = 'teacher' then
      raise exception 'Email "%" đã được đăng ký với vai trò Giáo viên. Vui lòng đăng nhập hoặc dùng email khác.', v_clean_email;
    elsif v_existing_role = 'student' then
      raise exception 'Email "%" đã được đăng ký với vai trò Học sinh. Vui lòng đăng nhập hoặc dùng email khác.', v_clean_email;
    else
      raise exception 'Email "%" đã tồn tại trên hệ thống. Vui lòng dùng email khác.', v_clean_email;
    end if;
  end if;

  v_new_id := gen_random_uuid();

  insert into auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    confirmation_token,
    recovery_token,
    email_change,
    email_change_token_new,
    raw_app_meta_data,
    raw_user_meta_data,
    is_sso_user,
    is_anonymous,
    created_at,
    updated_at
  )
  values (
    '00000000-0000-0000-0000-000000000000',
    v_new_id,
    'authenticated',
    'authenticated',
    v_clean_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')),
    now(),
    '',
    '',
    '',
    '',
    jsonb_build_object(
      'role', v_clean_role,
      'provider', 'email',
      'providers', array['email']
    ),
    jsonb_build_object(
      'role', v_clean_role,
      'full_name', v_clean_name,
      'email_verified', true
    ),
    false,
    false,
    now(),
    now()
  );

  insert into auth.identities (
    id,
    user_id,
    provider_id,
    identity_data,
    provider,
    last_sign_in_at,
    created_at,
    updated_at
  )
  values (
    gen_random_uuid(),
    v_new_id,
    v_new_id::text,
    jsonb_build_object(
      'sub', v_new_id::text,
      'email', v_clean_email,
      'email_verified', true,
      'phone_verified', false
    ),
    'email',
    now(),
    now(),
    now()
  );

  insert into public.users (id, email, full_name, role)
  values (v_new_id, v_clean_email, v_clean_name, v_clean_role)
  on conflict (id) do update
    set full_name = excluded.full_name,
        email = excluded.email,
        role = excluded.role;

  return v_new_id;
end;
$$;

create or replace function public.self_register_account(
  p_engine_secret text,
  p_full_name text,
  p_email text,
  p_password text,
  p_role text
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.self_register_account_internal(
    p_engine_secret, p_full_name, p_email, p_password, p_role
  );
$$;

grant execute on function private.self_register_account_internal(text, text, text, text, text) to anon, authenticated, service_role;
grant execute on function public.self_register_account(text, text, text, text, text) to anon, authenticated, service_role;
