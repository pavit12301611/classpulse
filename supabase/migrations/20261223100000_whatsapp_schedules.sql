-- Creator WhatsApp Daily Auto-Digest schedules (strictly creator-only RLS)
-- Zero WhatsApp session credentials are stored in client-readable tables.
-- Companion always-on Baileys worker reads enabled schedules via service_role.

CREATE TABLE IF NOT EXISTS public.class_whatsapp_schedules (
  class_id uuid PRIMARY KEY REFERENCES public.classes(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  send_time text NOT NULL DEFAULT '07:30' CHECK (send_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  target_jid text CHECK (target_jid IS NULL OR char_length(target_jid) <= 120),
  target_name text CHECK (target_name IS NULL OR char_length(target_name) <= 120),
  target_kind text CHECK (target_kind IS NULL OR target_kind IN ('group', 'contact')),
  include_events boolean NOT NULL DEFAULT true,
  include_pinned_notices boolean NOT NULL DEFAULT true,
  linked_phone text CHECK (linked_phone IS NULL OR char_length(linked_phone) <= 24),
  linked_name text CHECK (linked_name IS NULL OR char_length(linked_name) <= 120),
  last_sent_date date,
  last_error text CHECK (last_error IS NULL OR char_length(last_error) <= 400),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.class_whatsapp_schedules ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.class_whatsapp_schedules FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.class_whatsapp_schedules TO authenticated;

DROP POLICY IF EXISTS wa_sched_creator_select ON public.class_whatsapp_schedules;
CREATE POLICY wa_sched_creator_select
  ON public.class_whatsapp_schedules
  FOR SELECT
  TO authenticated
  USING (public.is_class_creator(class_id));

DROP POLICY IF EXISTS wa_sched_creator_insert ON public.class_whatsapp_schedules;
CREATE POLICY wa_sched_creator_insert
  ON public.class_whatsapp_schedules
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_class_creator(class_id));

DROP POLICY IF EXISTS wa_sched_creator_update ON public.class_whatsapp_schedules;
CREATE POLICY wa_sched_creator_update
  ON public.class_whatsapp_schedules
  FOR UPDATE
  TO authenticated
  USING (public.is_class_creator(class_id))
  WITH CHECK (public.is_class_creator(class_id));

DROP POLICY IF EXISTS wa_sched_creator_delete ON public.class_whatsapp_schedules;
CREATE POLICY wa_sched_creator_delete
  ON public.class_whatsapp_schedules
  FOR DELETE
  TO authenticated
  USING (public.is_class_creator(class_id));
