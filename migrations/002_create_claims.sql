BEGIN;

CREATE TABLE claims (
  uuid UUID PRIMARY KEY,
  promotion_uuid UUID NOT NULL,
  user_uuid VARCHAR(256) NOT NULL CHECK (length(trim(user_uuid)) > 0),
  queue_number BIGINT GENERATED ALWAYS AS IDENTITY,
  status TEXT NOT NULL CHECK (status IN ('WAITING', 'PENDING', 'CONFIRMED', 'FAILED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  retry_at TIMESTAMPTZ,
  lease_token UUID,
  lease_until TIMESTAMPTZ,
  quarantine_until TIMESTAMPTZ,
  CONSTRAINT claims_promotion_uuid_fkey FOREIGN KEY (promotion_uuid)
    REFERENCES promotions(uuid),
  CONSTRAINT claim_user_promotion_unique UNIQUE (promotion_uuid, user_uuid),
  CONSTRAINT claim_lease_is_complete CHECK ((lease_token IS NULL) = (lease_until IS NULL)),
  CONSTRAINT claim_lease_is_pending CHECK (lease_token IS NULL OR status = 'PENDING'),
  CONSTRAINT claim_quarantine_is_failed CHECK (quarantine_until IS NULL OR status = 'FAILED')
);

CREATE INDEX claims_waiting_fifo_idx ON claims (promotion_uuid, queue_number)
  WHERE status = 'WAITING';
CREATE INDEX claims_pending_retry_idx ON claims (retry_at, lease_until, uuid)
  WHERE status = 'PENDING';
CREATE INDEX claims_quarantine_due_idx ON claims (quarantine_until, promotion_uuid)
  WHERE quarantine_until IS NOT NULL;
CREATE INDEX claims_quarantine_promotion_idx ON claims (promotion_uuid, quarantine_until)
  WHERE quarantine_until IS NOT NULL;

COMMIT;
