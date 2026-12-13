BEGIN;
CREATE SCHEMA veritas;
CREATE TABLE veritas.decision (
 request_id text PRIMARY KEY CHECK(request_id ~ '^[a-f0-9]{64}$'),
 machine_id text NOT NULL REFERENCES identitas.machine(machine_id),
 evidence_hash text NOT NULL CHECK(evidence_hash ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 votes jsonb NOT NULL
);
REVOKE ALL ON SCHEMA veritas FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA veritas FROM PUBLIC;
COMMIT;
