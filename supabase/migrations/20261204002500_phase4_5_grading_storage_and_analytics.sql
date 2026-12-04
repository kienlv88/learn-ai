-- 1. Add duration_seconds to public.submissions for student speed analytics
alter table public.submissions
  add column if not exists duration_seconds integer check (duration_seconds is null or duration_seconds >= 0);

-- 2. Internal server-only secret table in private schema (inaccessible to PostgREST / authenticated)
create table if not exists private.system_config (
  key text primary key,
  value text not null,
  created_at timestamptz not null default now()
);

insert into private.system_config (key, value)
values ('grading_secret', md5(gen_random_uuid()::text) || md5(gen_random_uuid()::text))
on conflict (key) do nothing;

-- 3. Private Storage bucket for handwritten submission images
insert into storage.buckets (id, name, public, file_size_limit)
values ('submission-images', 'submission-images', false, 20971520)
on conflict (id) do nothing;

-- Path format: <assignment_id>/<student_id>/<uuid>-<filename>
create or replace function private.can_upload_submission_image(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_seg1 text;
  v_seg2 text;
  v_assignment_id uuid;
  v_student_id uuid;
begin
  v_seg1 := split_part(p_object_name, '/', 1);
  v_seg2 := split_part(p_object_name, '/', 2);
  if v_seg1 !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or v_seg2 !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_assignment_id := v_seg1::uuid;
  v_student_id := v_seg2::uuid;

  return v_student_id = (select auth.uid())
     and private.can_student_submit_assignment(v_assignment_id);
end;
$$;

create or replace function private.can_read_submission_image(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_seg1 text;
  v_seg2 text;
  v_assignment_id uuid;
  v_student_id uuid;
begin
  v_seg1 := split_part(p_object_name, '/', 1);
  v_seg2 := split_part(p_object_name, '/', 2);
  if v_seg1 !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or v_seg2 !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_assignment_id := v_seg1::uuid;
  v_student_id := v_seg2::uuid;

  return v_student_id = (select auth.uid())
      or private.is_assignment_teacher(v_assignment_id);
end;
$$;

grant execute on function private.can_upload_submission_image(text) to authenticated, service_role;
grant execute on function private.can_read_submission_image(text) to authenticated, service_role;

create policy "submission_images_storage_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'submission-images'
    and (select private.can_read_submission_image(name))
  );

create policy "submission_images_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'submission-images'
    and (select private.can_upload_submission_image(name))
  );

create policy "submission_images_storage_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'submission-images'
    and (select private.can_upload_submission_image(name))
  )
  with check (
    bucket_id = 'submission-images'
    and (select private.can_upload_submission_image(name))
  );

create policy "submission_images_storage_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'submission-images'
    and (select private.can_upload_submission_image(name))
  );

-- 4. Secure Server-Verified Grading & Analytics Persistence Functions
create or replace function private.record_graded_submission_internal(
  p_engine_secret text,
  p_assignment_id uuid,
  p_student_id uuid,
  p_answers_json jsonb,
  p_image_urls text[],
  p_score numeric,
  p_ai_feedback_json jsonb,
  p_duration_seconds integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_expected_secret text;
  v_submission_id uuid;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Chưa xác thực người dùng.';
  end if;

  select sc.value into v_expected_secret
  from private.system_config sc
  where sc.key = 'grading_secret';

  if p_engine_secret is distinct from v_expected_secret then
    raise exception 'Không có quyền ghi điểm trực tiếp từ trình duyệt.';
  end if;

  if not (
    (v_uid = p_student_id and private.can_student_submit_assignment(p_assignment_id))
    or private.is_assignment_teacher(p_assignment_id)
  ) then
    raise exception 'Không có quyền nộp hoặc chấm bài tập này.';
  end if;

  insert into public.submissions (
    assignment_id,
    student_id,
    answers_json,
    image_urls,
    score,
    ai_feedback_json,
    duration_seconds,
    submitted_at,
    graded_at
  )
  values (
    p_assignment_id,
    p_student_id,
    coalesce(p_answers_json, '{}'::jsonb),
    coalesce(p_image_urls, '{}'::text[]),
    p_score,
    coalesce(p_ai_feedback_json, '{}'::jsonb),
    p_duration_seconds,
    now(),
    now()
  )
  on conflict (assignment_id, student_id) do update
    set answers_json = excluded.answers_json,
        image_urls = excluded.image_urls,
        score = excluded.score,
        ai_feedback_json = excluded.ai_feedback_json,
        duration_seconds = coalesce(excluded.duration_seconds, public.submissions.duration_seconds),
        submitted_at = case
          when v_uid = p_student_id then now()
          else public.submissions.submitted_at
        end,
        graded_at = now()
  returning id into v_submission_id;

  update public.assignment_attempts
  set draft_answers_json = coalesce(p_answers_json, '{}'::jsonb),
      submitted_at = coalesce(submitted_at, now())
  where assignment_id = p_assignment_id
    and student_id = p_student_id;

  return v_submission_id;
end;
$$;

grant execute on function private.record_graded_submission_internal(text, uuid, uuid, jsonb, text[], numeric, jsonb, integer) to authenticated, service_role;

create or replace function public.record_graded_submission(
  p_engine_secret text,
  p_assignment_id uuid,
  p_student_id uuid,
  p_answers_json jsonb,
  p_image_urls text[],
  p_score numeric,
  p_ai_feedback_json jsonb,
  p_duration_seconds integer default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.record_graded_submission_internal(
    p_engine_secret,
    p_assignment_id,
    p_student_id,
    p_answers_json,
    p_image_urls,
    p_score,
    p_ai_feedback_json,
    p_duration_seconds
  );
$$;

grant execute on function public.record_graded_submission(text, uuid, uuid, jsonb, text[], numeric, jsonb, integer) to authenticated;

create or replace function private.record_student_analytics_internal(
  p_engine_secret text,
  p_student_id uuid,
  p_class_id uuid,
  p_weak_topics_json jsonb,
  p_strengths_json jsonb,
  p_trend_summary text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_expected_secret text;
  v_analytics_id uuid;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Chưa xác thực người dùng.';
  end if;

  select sc.value into v_expected_secret
  from private.system_config sc
  where sc.key = 'grading_secret';

  if p_engine_secret is distinct from v_expected_secret
     and not private.is_class_teacher(p_class_id) then
    raise exception 'Không có quyền cập nhật báo cáo phân tích học tập.';
  end if;

  if not (
    (v_uid = p_student_id and private.is_class_member(p_class_id, true))
    or private.is_class_teacher(p_class_id)
  ) then
    raise exception 'Học sinh không thuộc lớp học này.';
  end if;

  insert into public.student_analytics (
    student_id,
    class_id,
    weak_topics_json,
    strengths_json,
    trend_summary,
    updated_at
  )
  values (
    p_student_id,
    p_class_id,
    coalesce(p_weak_topics_json, '[]'::jsonb),
    coalesce(p_strengths_json, '[]'::jsonb),
    coalesce(p_trend_summary, ''),
    now()
  )
  on conflict (student_id, class_id) do update
    set weak_topics_json = excluded.weak_topics_json,
        strengths_json = excluded.strengths_json,
        trend_summary = excluded.trend_summary,
        updated_at = now()
  returning id into v_analytics_id;

  return v_analytics_id;
end;
$$;

grant execute on function private.record_student_analytics_internal(text, uuid, uuid, jsonb, jsonb, text) to authenticated, service_role;

create or replace function public.record_student_analytics(
  p_engine_secret text,
  p_student_id uuid,
  p_class_id uuid,
  p_weak_topics_json jsonb,
  p_strengths_json jsonb,
  p_trend_summary text
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.record_student_analytics_internal(
    p_engine_secret,
    p_student_id,
    p_class_id,
    p_weak_topics_json,
    p_strengths_json,
    p_trend_summary
  );
$$;

grant execute on function public.record_student_analytics(text, uuid, uuid, jsonb, jsonb, text) to authenticated;
