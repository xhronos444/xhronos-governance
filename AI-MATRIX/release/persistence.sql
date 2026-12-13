BEGIN;
CREATE SCHEMA matrix_demo;
CREATE TABLE matrix_demo.run (id uuid PRIMARY KEY, scenario text NOT NULL CHECK(scenario IN ('normal','revoked','critical','violation','expired')), result jsonb NOT NULL CHECK(result->>'mode'='SIMULATION'), created_at timestamptz NOT NULL DEFAULT clock_timestamp());
REVOKE ALL ON SCHEMA matrix_demo FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA matrix_demo FROM PUBLIC;
COMMIT;