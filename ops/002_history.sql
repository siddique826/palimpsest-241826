BEGIN;
ALTER TABLE decision ADD COLUMN IF NOT EXISTS "requestId" text, ADD COLUMN IF NOT EXISTS release text, ADD COLUMN IF NOT EXISTS response text;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='valid_archive_event') THEN
 ALTER TABLE decision ADD CONSTRAINT valid_archive_event CHECK(version>0 AND actor IN ('curator','examiner','historian') AND length(key) BETWEEN 1 AND 80 AND folio ~ '^[a-z0-9-]{1,40}$');
 END IF;
END $$;
CREATE OR REPLACE FUNCTION protect_archive() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Append only'; END $$;
DROP TRIGGER IF EXISTS protect_history ON decision;
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE OR TRUNCATE ON decision FOR EACH STATEMENT EXECUTE FUNCTION protect_archive();
COMMIT;
