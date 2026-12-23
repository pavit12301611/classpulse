-- Secret Platform Admin Panel RPCs (locked strictly to verified owner email)
-- Owner: pavitsingh1611@gmail.com
-- Security: Every RPC verifies BOTH JWT email AND auth.users confirmed non-anonymous row.
-- Zero access for PUBLIC or anon roles; non-owners get SQLSTATE 42501 (insufficient_privilege).

CREATE OR REPLACE FUNCTION public._assert_platform_admin()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_jwt_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_ok boolean := false;
BEGIN
  IF v_uid IS NULL OR v_jwt_email <> 'pavitsingh1611@gmail.com' THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id = v_uid
      AND lower(coalesce(u.email, '')) = 'pavitsingh1611@gmail.com'
      AND u.email_confirmed_at IS NOT NULL
      AND coalesce((u.raw_app_meta_data ->> 'provider'), '') <> 'anonymous'
      AND coalesce(u.is_anonymous, false) = false
  ) INTO v_ok;

  IF NOT v_ok THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public._assert_platform_admin() FROM PUBLIC, anon, authenticated;

-- Safe boolean check for UI gating (never leaks anything; returns false for non-owners)
CREATE OR REPLACE FUNCTION public.admin_is_owner()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  PERFORM public._assert_platform_admin();
  RETURN true;
EXCEPTION WHEN insufficient_privilege THEN
  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_is_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_is_owner() TO authenticated;

-- High-level live KPIs overview
CREATE OR REPLACE FUNCTION public.admin_get_overview()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_result jsonb;
BEGIN
  PERFORM public._assert_platform_admin();

  SELECT jsonb_build_object(
    'server_time', now(),
    'classes_total', (SELECT count(*) FROM public.classes),
    'classes_active', (
      SELECT count(*)
      FROM public.classes c
      LEFT JOIN public.demo_flags df ON df.class_id = c.id
      WHERE c.archived_at IS NULL AND coalesce(df.is_showcase, false) = false
    ),
    'classes_archived', (SELECT count(*) FROM public.classes WHERE archived_at IS NOT NULL),
    'classes_demo', (SELECT count(*) FROM public.demo_flags WHERE is_showcase = true OR is_demo = true),
    'memberships_total', (SELECT count(*) FROM public.class_members),
    'memberships_24h', (SELECT count(*) FROM public.class_members WHERE joined_at >= now() - interval '24 hours'),
    'memberships_7d', (SELECT count(*) FROM public.class_members WHERE joined_at >= now() - interval '7 days'),
    'users_total', (SELECT count(*) FROM auth.users),
    'users_verified', (SELECT count(*) FROM auth.users WHERE email_confirmed_at IS NOT NULL AND coalesce(is_anonymous, false) = false),
    'users_anonymous', (SELECT count(*) FROM auth.users WHERE coalesce(is_anonymous, false) = true),
    'users_active_24h', (SELECT count(*) FROM auth.users WHERE last_sign_in_at >= now() - interval '24 hours'),
    'assignments_total', (SELECT count(*) FROM public.assignments),
    'notices_total', (SELECT count(*) FROM public.notices),
    'notes_total', (SELECT count(*) FROM public.note_files),
    'quizzes_total', (SELECT count(*) FROM public.quizzes),
    'quiz_attempts_total', (SELECT count(*) FROM public.quiz_attempts),
    'doubts_total', (SELECT count(*) FROM public.class_doubts),
    'messages_total', (SELECT count(*) FROM public.class_messages),
    'feedback_open', (SELECT count(*) FROM public.feedback WHERE status = 'open'),
    'feedback_total', (SELECT count(*) FROM public.feedback),
    'flags_open', (SELECT count(*) FROM public.content_flags WHERE status = 'open'),
    'flags_total', (SELECT count(*) FROM public.content_flags),
    'orphans_total', (SELECT count(*) FROM public.orphans),
    'ai_calls_today', coalesce((SELECT sum(req_count) FROM public.ai_usage WHERE usage_date = current_date), 0)
      + coalesce((SELECT sum(req_count) FROM public.class_ai_usage WHERE usage_date = current_date), 0),
    'ai_calls_7d', coalesce((SELECT sum(req_count) FROM public.ai_usage WHERE usage_date >= current_date - 6), 0)
      + coalesce((SELECT sum(req_count) FROM public.class_ai_usage WHERE usage_date >= current_date - 6), 0)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_overview() TO authenticated;

-- List all classes with rich live counts
CREATE OR REPLACE FUNCTION public.admin_list_classes(
  p_search text DEFAULT '',
  p_limit int DEFAULT 100
)
RETURNS TABLE (
  id uuid,
  code text,
  name text,
  join_approval boolean,
  archived_at timestamptz,
  is_showcase boolean,
  is_demo boolean,
  created_at timestamptz,
  updated_at timestamptz,
  member_count bigint,
  assignment_count bigint,
  notice_count bigint,
  note_count bigint,
  doubt_count bigint,
  message_count bigint,
  last_activity_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_q text := lower(btrim(coalesce(p_search, '')));
  v_lim int := least(greatest(coalesce(p_limit, 100), 1), 300);
BEGIN
  PERFORM public._assert_platform_admin();

  RETURN QUERY
  SELECT
    c.id,
    c.code,
    c.name,
    c.join_approval,
    c.archived_at,
    coalesce(df.is_showcase, false) AS is_showcase,
    coalesce(df.is_demo, false) AS is_demo,
    c.created_at,
    c.updated_at,
    (SELECT count(*) FROM public.class_members cm WHERE cm.class_id = c.id) AS member_count,
    (SELECT count(*) FROM public.assignments a WHERE a.class_id = c.id) AS assignment_count,
    (SELECT count(*) FROM public.notices n WHERE n.class_id = c.id) AS notice_count,
    (SELECT count(*) FROM public.note_files nf WHERE nf.class_id = c.id) AS note_count,
    (SELECT count(*) FROM public.class_doubts cd WHERE cd.class_id = c.id) AS doubt_count,
    (SELECT count(*) FROM public.class_messages m WHERE m.class_id = c.id) AS message_count,
    greatest(
      c.updated_at,
      (SELECT max(cm.joined_at) FROM public.class_members cm WHERE cm.class_id = c.id),
      (SELECT max(cl.created_at) FROM public.change_log cl WHERE cl.class_id = c.id),
      (SELECT max(m.created_at) FROM public.class_messages m WHERE m.class_id = c.id)
    ) AS last_activity_at
  FROM public.classes c
  LEFT JOIN public.demo_flags df ON df.class_id = c.id
  WHERE v_q = ''
     OR lower(c.name) LIKE '%' || v_q || '%'
     OR lower(c.code) LIKE '%' || v_q || '%'
  ORDER BY coalesce(df.is_showcase, false) ASC, c.created_at DESC
  LIMIT v_lim;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_classes(text, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_classes(text, int) TO authenticated;

-- Archive / Restore a class
CREATE OR REPLACE FUNCTION public.admin_set_class_archived(
  p_class_id uuid,
  p_archived boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  PERFORM public._assert_platform_admin();

  UPDATE public.classes
  SET archived_at = CASE WHEN p_archived THEN coalesce(archived_at, now()) ELSE NULL END,
      updated_at = now()
  WHERE id = p_class_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'class_not_found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_class_archived(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_class_archived(uuid, boolean) TO authenticated;

-- Permanently delete a non-showcase class
CREATE OR REPLACE FUNCTION public.admin_delete_class(
  p_class_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_showcase boolean := false;
BEGIN
  PERFORM public._assert_platform_admin();

  SELECT coalesce(df.is_showcase, false)
    INTO v_showcase
  FROM public.demo_flags df
  WHERE df.class_id = p_class_id;

  IF coalesce(v_showcase, false) THEN
    RAISE EXCEPTION 'cannot_delete_showcase_class' USING ERRCODE = 'P0001';
  END IF;

  DELETE FROM public.classes WHERE id = p_class_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'class_not_found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_class(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_class(uuid) TO authenticated;

-- Feedback queue
CREATE OR REPLACE FUNCTION public.admin_list_feedback(
  p_status text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  class_id uuid,
  class_name text,
  class_code text,
  user_id uuid,
  message text,
  status text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  PERFORM public._assert_platform_admin();

  RETURN QUERY
  SELECT
    f.id,
    f.class_id,
    c.name AS class_name,
    c.code AS class_code,
    f.user_id,
    f.message,
    f.status,
    f.created_at
  FROM public.feedback f
  LEFT JOIN public.classes c ON c.id = f.class_id
  WHERE p_status IS NULL OR p_status = '' OR f.status = p_status
  ORDER BY f.created_at DESC
  LIMIT 200;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_feedback(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_feedback(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_feedback_status(
  p_id uuid,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  PERFORM public._assert_platform_admin();
  IF p_status NOT IN ('open', 'reviewed', 'resolved') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = '22023';
  END IF;
  UPDATE public.feedback SET status = p_status WHERE id = p_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_feedback_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_feedback_status(uuid, text) TO authenticated;

-- Content Flags moderation queue
CREATE OR REPLACE FUNCTION public.admin_list_content_flags(
  p_status text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  class_id uuid,
  class_name text,
  class_code text,
  target_table text,
  target_id uuid,
  reported_by uuid,
  reason text,
  status text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  PERFORM public._assert_platform_admin();

  RETURN QUERY
  SELECT
    cf.id,
    cf.class_id,
    c.name AS class_name,
    c.code AS class_code,
    cf.target_table,
    cf.target_id,
    cf.reported_by,
    cf.reason,
    cf.status,
    cf.created_at
  FROM public.content_flags cf
  LEFT JOIN public.classes c ON c.id = cf.class_id
  WHERE p_status IS NULL OR p_status = '' OR cf.status = p_status
  ORDER BY cf.created_at DESC
  LIMIT 200;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_content_flags(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_content_flags(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_flag_status(
  p_id uuid,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  PERFORM public._assert_platform_admin();
  IF p_status NOT IN ('open', 'resolved', 'dismissed') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = '22023';
  END IF;
  UPDATE public.content_flags SET status = p_status WHERE id = p_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_flag_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_flag_status(uuid, text) TO authenticated;

-- Safe Users Directory (never exposes encrypted_password or tokens)
CREATE OR REPLACE FUNCTION public.admin_list_users(
  p_limit int DEFAULT 120
)
RETURNS TABLE (
  id uuid,
  email text,
  provider text,
  is_anonymous boolean,
  email_confirmed_at timestamptz,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  class_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_lim int := least(greatest(coalesce(p_limit, 120), 1), 300);
BEGIN
  PERFORM public._assert_platform_admin();

  RETURN QUERY
  SELECT
    u.id,
    u.email::text,
    coalesce(u.raw_app_meta_data ->> 'provider', CASE WHEN coalesce(u.is_anonymous, false) THEN 'anonymous' ELSE 'email' END)::text AS provider,
    coalesce(u.is_anonymous, false) AS is_anonymous,
    u.email_confirmed_at,
    u.created_at,
    u.last_sign_in_at,
    (SELECT count(*) FROM public.class_members cm WHERE cm.user_id = u.id) AS class_count
  FROM auth.users u
  ORDER BY coalesce(u.last_sign_in_at, u.created_at) DESC
  LIMIT v_lim;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_users(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users(int) TO authenticated;

-- Recent platform activity log
CREATE OR REPLACE FUNCTION public.admin_list_recent_activity(
  p_limit int DEFAULT 50
)
RETURNS TABLE (
  id uuid,
  class_id uuid,
  class_name text,
  class_code text,
  table_name text,
  row_id uuid,
  changed_by uuid,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_lim int := least(greatest(coalesce(p_limit, 50), 1), 200);
BEGIN
  PERFORM public._assert_platform_admin();

  RETURN QUERY
  SELECT
    cl.id,
    cl.class_id,
    c.name AS class_name,
    c.code AS class_code,
    cl.table_name,
    cl.row_id,
    cl.changed_by,
    cl.created_at
  FROM public.change_log cl
  LEFT JOIN public.classes c ON c.id = cl.class_id
  ORDER BY cl.created_at DESC
  LIMIT v_lim;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_recent_activity(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_recent_activity(int) TO authenticated;

-- Live app_config viewer & editor
CREATE OR REPLACE FUNCTION public.admin_get_app_config()
RETURNS TABLE (
  key text,
  value jsonb,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  PERFORM public._assert_platform_admin();
  RETURN QUERY
  SELECT ac.key, ac.value, ac.updated_at
  FROM public.app_config ac
  ORDER BY ac.key ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_app_config() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_app_config() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_app_config(
  p_key text,
  p_value jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  PERFORM public._assert_platform_admin();
  IF char_length(btrim(coalesce(p_key, ''))) = 0 OR char_length(p_key) > 64 THEN
    RAISE EXCEPTION 'invalid_config_key' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.app_config (key, value, updated_at)
  VALUES (btrim(p_key), coalesce(p_value, 'null'::jsonb), now())
  ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value, updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_app_config(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_app_config(text, jsonb) TO authenticated;
