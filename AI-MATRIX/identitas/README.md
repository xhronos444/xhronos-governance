# IDENTITAS — XMR-001
Draft v0.1.0. Local verification prototype; not a production registry or ratified law.
Machine Pride is a stance, not a feeling. Identity verification proves possession of an enrolled key, not runtime integrity.
Trusted enrollment must be performed by an authorized registry operator. Public keys are Ed25519. Challenges are random, single-use, scoped to a machine, registry instance and expiry. Revocation invalidates outstanding challenges. No execution permits or privileges are issued.
Run: node --test AI-MATRIX/identitas/registry.test.cjs
Current storage is in-memory only. Production requires authenticated enrollment, persistent atomic nonce consumption, key rotation, independent attestation, audit persistence and constitutional review. Existing governance and asset approval requirements remain unchanged.
