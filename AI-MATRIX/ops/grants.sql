-- Apply only after creating a dedicated LOGIN role matrix_app without elevated privileges.
GRANT USAGE ON SCHEMA identitas,veritas,iudicium,memoria TO matrix_app;
GRANT SELECT, INSERT ON identitas.machine TO matrix_app;
GRANT UPDATE (revoked_at) ON identitas.machine TO matrix_app;
GRANT SELECT,INSERT,DELETE ON identitas.challenge TO matrix_app;
GRANT UPDATE(consumed_at) ON identitas.challenge TO matrix_app;
GRANT SELECT,INSERT ON identitas.possession,veritas.decision,iudicium.judgment TO matrix_app;
GRANT SELECT ON memoria.event TO matrix_app;
