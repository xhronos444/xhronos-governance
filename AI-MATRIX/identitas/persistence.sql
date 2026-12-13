-- XMR-001 draft; not applied to any database.
BEGIN;
CREATE SCHEMA IF NOT EXISTS identitas;
CREATE TABLE identitas.machine (
 machine_id text PRIMARY KEY CHECK (machine_id ~ '^[A-Za-z0-9_-]{1,80}$'),
 public_key_pem text NOT NULL,
 enrolled_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz,
 architecture_hash text CHECK (architecture_hash ~ '^[a-f0-9]{64}$')
);
CREATE TABLE identitas.challenge (
 nonce text PRIMARY KEY CHECK (nonce ~ '^[a-f0-9]{64}$'),
 machine_id text NOT NULL REFERENCES identitas.machine(machine_id),
 message text NOT NULL,
 expires_at timestamptz NOT NULL,
 consumed_at timestamptz
);
CREATE TABLE identitas.possession (
 nonce text PRIMARY KEY REFERENCES identitas.challenge(nonce) ON DELETE CASCADE,
 machine_id text NOT NULL REFERENCES identitas.machine(machine_id),
 verified_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX challenge_expiry ON identitas.challenge(expires_at);
REVOKE ALL ON SCHEMA identitas FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA identitas FROM PUBLIC;
COMMIT;
-- Service adapter must authenticate enrollment, lock machine row before
-- challenge consumption or revocation, and atomically consume nonce.
-- No privileges granted here. No runtime attestation implied.
