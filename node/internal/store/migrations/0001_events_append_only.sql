-- Carried over from apps/server/drizzle/0001_events_append_only.sql (DIW-955): the same tables and constraints.
-- The event log is append-only (docs/03 §4, docs/14 §1: audit). Writes go through
-- EventLog.append; anything that tries to change or remove history fails here.
-- Compacting old run logs (docs/03 §4) will replace this with a narrower rule in its own migration.
CREATE FUNCTION events_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'events is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER events_no_update_or_delete
  BEFORE UPDATE OR DELETE ON "events"
  FOR EACH ROW EXECUTE FUNCTION events_append_only();

CREATE TRIGGER events_no_truncate
  BEFORE TRUNCATE ON "events"
  FOR EACH STATEMENT EXECUTE FUNCTION events_append_only();
