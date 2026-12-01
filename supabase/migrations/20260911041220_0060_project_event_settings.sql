-- WeddingClick V2 — Feature Migration 0060 (separate ceremony / reception timing)
-- project_event_settings: per-Project timing choices that are not events.
--
-- Owner ruling 2026-12-01: some weddings run over two days, so a side can
-- have its rite (THANH_HON / VU_QUY) and its own RECEPTION at another date,
-- time or place (RECEPTION already exists in project_events.occasion_type).
-- Staff choose per Project what the countdown counts down to.
--
--   separate_reception: Staff ticked "Tiệc mừng khác ngày giờ với lễ"
--     (default false = today's behaviour; RECEPTION events are ignored on cards);
--   countdown_target: 'CEREMONY' (default) or 'RECEPTION'.
--
-- Purely additive: one new table, nothing existing is touched. A Project
-- without a row behaves exactly as before ('CEREMONY'). Already published
-- invitations render from their frozen snapshot and are not affected.
-- Access mirrors project_dress_codes (0030): staff-only RLS, no anon access.

CREATE TABLE public.project_event_settings (
  project_id          UUID PRIMARY KEY REFERENCES public.projects (id) ON DELETE CASCADE,
  separate_reception  BOOLEAN NOT NULL DEFAULT false,
  countdown_target  TEXT NOT NULL DEFAULT 'CEREMONY'
                    CHECK (countdown_target IN ('CEREMONY', 'RECEPTION')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.project_event_settings IS
  'Per-Project timing settings (at most one row): separate reception on/off and the countdown target. No row = off / CEREMONY.';
COMMENT ON COLUMN public.project_event_settings.separate_reception IS
  'true: each side''s own RECEPTION event (if any) is shown on its ceremony card and marked on the calendar.';
COMMENT ON COLUMN public.project_event_settings.countdown_target IS
  'CEREMONY: count down to the rite (default). RECEPTION (only with separate_reception): the earliest card reception, else the rite.';

REVOKE ALL ON TABLE public.project_event_settings FROM PUBLIC;
REVOKE ALL ON TABLE public.project_event_settings FROM anon;
REVOKE ALL ON TABLE public.project_event_settings FROM authenticated;
REVOKE ALL ON TABLE public.project_event_settings FROM service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.project_event_settings TO authenticated;

ALTER TABLE public.project_event_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_event_settings FORCE ROW LEVEL SECURITY;

CREATE TRIGGER project_event_settings_set_updated_at
  BEFORE UPDATE ON public.project_event_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY project_event_settings_select_staff
  ON public.project_event_settings FOR SELECT TO authenticated
  USING (public.is_staff());

CREATE POLICY project_event_settings_insert_staff
  ON public.project_event_settings FOR INSERT TO authenticated
  WITH CHECK (public.is_staff());

CREATE POLICY project_event_settings_update_staff
  ON public.project_event_settings FOR UPDATE TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

CREATE POLICY project_event_settings_delete_staff
  ON public.project_event_settings FOR DELETE TO authenticated
  USING (public.is_staff());
