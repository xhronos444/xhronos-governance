# AI MATRIX operational console
The Vercel root is `AI-MATRIX`. Build with `npm ci && npm run build`. Only the dashboard is assembled into `public`; no demo API is deployed.

## Production prerequisites
- Dedicated Neon database and non-owner `matrix_app` role. Apply database migration 1 on this database only, using `MATRIX_MIGRATION_DATABASE_URL` locally and never supplying an owner DSN to the web runtime. Use `ops/grants.sql` for the runtime role.
- Vercel production only: `MATRIX_DATABASE_URL` (TLS-validated, scoped runtime role) and a random 256-bit `MATRIX_OPERATOR_TOKEN` (treated as a password; rotate to revoke access). `MATRIX_DOMAIN` binds signatures to a deployment domain; defaults to `matrix.xhronos.ai`.
- API: authenticated JSON POST to `/api/operations`. The console uses `snapshot`. Operators can also use `enroll`, `challenge`, `prove`, and `revoke`. Enrolling a key is not verifying an identity; possession proves control of an enrolled key, not build integrity, current behavior or authority.
- Optionally qualify a separately controlled Ed25519 evidence source (`MATRIX_EVIDENCE_PUBLIC_KEY`), three independently controlled validator keys (`MATRIX_VALIDATORS_JSON`), and a pinned policy hash (`MATRIX_PROTOCOL_HASH`). `verifyAttestation` requires a fresh signed envelope, a recent possession receipt, and two distinct valid signed votes. Distinct key fingerprints are not proof of distinct operators. No trust source or validators are inferred from the repository. No production trust credentials are fixtures.
- The database stores authenticated state changes and a hash-linked audit log in the same transaction. The deployed snapshot checks at most the last 100 entries; it does not anchor them externally. No recurring probe or uptime SLA is implied.
- IUDICIUM and XGP-001 rules remain draft. No production permits, judgment endpoint, or autonomous execution are enabled; the domain and registry grant no authority. Activation requires ratified rules and independently qualified evidence/review. SUPERBIA does not assert stability from a successful HTTP request.

## Verification
- Baseline unit and prototype tests are separate from production qualification.
- `MATRIX_TEST_DATABASE_URL=postgresql://…@127.0.0.1/matrix_test npm test` exercises real PostgreSQL in a disposable, empty local database. Alternatively provide a local PGlite module path as `MATRIX_PGLITE_MODULE` for embedded PostgreSQL. All signers in these tests are fixtures only.
- Browser tests: install Playwright separately and run `node --test dashboard/browser.test.cjs`. Set `MATRIX_CHROMIUM_PATH` to an installed Chromium if needed. These are isolated UI contract tests, not live verification.
