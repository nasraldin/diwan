-- The event log is append-only (docs/03 §4, docs/14 §1: audit). Writes go through
-- EventLog.append; anything that tries to change or remove history fails here.
-- Compacting old run logs (docs/03 §4) will replace this with a narrower rule in its own migration.
CREATE FUNCTION diwan_events_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'events is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER events_no_update_or_delete
  BEFORE UPDATE OR DELETE ON "events"
  FOR EACH ROW EXECUTE FUNCTION diwan_events_append_only();
--> statement-breakpoint
CREATE TRIGGER events_no_truncate
  BEFORE TRUNCATE ON "events"
  FOR EACH STATEMENT EXECUTE FUNCTION diwan_events_append_only();
