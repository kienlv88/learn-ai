-- ==========================================================
-- Fix Admin JWT app_metadata & handle_new_user() trigger
-- ==========================================================

-- 1. Update handle_new_user() trigger to preserve 'admin', 'teacher', and 'student'
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_raw_role text;
  v_role text;
  v_name text;
begin
  v_raw_role := coalesce(
    new.raw_app_meta_data->>'role',
    new.raw_user_meta_data->>'role',
    'student'
  );

  v_role := case
    when v_raw_role = 'admin' then 'admin'
    when v_raw_role = 'teacher' then 'teacher'
    else 'student'
  end;

  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    split_part(coalesce(new.email, 'user@lophoc.vn'), '@', 1)
  );

  insert into public.users (id, email, full_name, role)
  values (new.id, lower(coalesce(new.email, '')), v_name, v_role)
  on conflict (id) do update
    set email = excluded.email,
        full_name = case
          when public.users.full_name = '' then excluded.full_name
          else public.users.full_name
        end;

  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', v_role)
  where id = new.id;

  return new;
end;
$$;

-- 2. Sync existing admin@lophoc.vn app_metadata.role = 'admin'
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb,
    updated_at = now()
where lower(email) = 'admin@lophoc.vn';
