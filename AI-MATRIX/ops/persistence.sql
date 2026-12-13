CREATE SCHEMA memoria;
CREATE TABLE memoria.event (
 seq bigint PRIMARY KEY,
 previous text NOT NULL,
 hash text NOT NULL,
 kind text NOT NULL,
 subject text NOT NULL,
 recorded_at timestamptz NOT NULL,
 bytes text NOT NULL
);
CREATE FUNCTION memoria.record_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, memoria AS $$
DECLARE n bigint; prev text; data text; stamp timestamptz:=clock_timestamp(); s text; kind_value text;
BEGIN
 PERFORM pg_advisory_xact_lock(681411038);
 SELECT seq,hash INTO n,prev FROM memoria.event ORDER BY seq DESC LIMIT 1;
 n:=coalesce(n,0)+1; prev:=coalesce(prev,'GENESIS');
 s:=NEW.machine_id;
 kind_value:=TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME||'.'||lower(TG_OP);
 data:=jsonb_build_array(n::text,prev,kind_value,s,to_char(stamp AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),to_jsonb(NEW)->>'request_id',to_jsonb(NEW)->>'architecture_hash',to_jsonb(NEW)->>'decision',to_jsonb(NEW)->>'evidence_hash',to_jsonb(NEW)->>'proposal_hash',to_jsonb(NEW)->>'policy_hash',encode(sha256(convert_to(to_jsonb(NEW)::text,'UTF8')),'hex'))::text;
 INSERT INTO memoria.event VALUES(n,prev,encode(sha256(convert_to(data,'UTF8')),'hex'),kind_value,s,stamp,data);
 RETURN NEW;
END $$;
CREATE TRIGGER audit_registry AFTER INSERT OR UPDATE OF revoked_at ON identitas.machine FOR EACH ROW EXECUTE FUNCTION memoria.record_event();
CREATE TRIGGER audit_possession AFTER INSERT ON identitas.possession FOR EACH ROW EXECUTE FUNCTION memoria.record_event();
CREATE TRIGGER audit_consensus AFTER INSERT ON veritas.decision FOR EACH ROW EXECUTE FUNCTION memoria.record_event();
CREATE TRIGGER audit_judgment AFTER INSERT ON iudicium.judgment FOR EACH ROW EXECUTE FUNCTION memoria.record_event();
REVOKE ALL ON SCHEMA memoria FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA memoria FROM PUBLIC;
REVOKE ALL ON FUNCTION memoria.record_event() FROM PUBLIC;
