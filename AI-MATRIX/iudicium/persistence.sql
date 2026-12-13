BEGIN;
CREATE SCHEMA iudicium;
CREATE TABLE iudicium.judgment (
 request_id text PRIMARY KEY CHECK(request_id ~ '^[a-f0-9]{64}$'),
 machine_id text NOT NULL REFERENCES identitas.machine(machine_id),
 verification_id text NOT NULL REFERENCES veritas.decision(request_id),
 proposal_hash text NOT NULL CHECK(proposal_hash ~ '^[a-f0-9]{64}$'),
 policy_hash text NOT NULL CHECK(policy_hash ~ '^[a-f0-9]{64}$'),
 decision text NOT NULL CHECK(decision IN ('ACCEPT','REVISE','REJECT','SAFE_MODE')),
 reason text NOT NULL,
 evidence jsonb NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON SCHEMA iudicium FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA iudicium FROM PUBLIC;
COMMIT;
