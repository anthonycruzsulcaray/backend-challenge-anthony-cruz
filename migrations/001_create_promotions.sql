BEGIN;

CREATE TABLE promotions (
  uuid UUID PRIMARY KEY,
  capacity BIGINT NOT NULL CHECK (capacity > 0),
  occupied_count BIGINT NOT NULL DEFAULT 0,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT promotion_occupied_count_is_valid
    CHECK (occupied_count >= 0 AND occupied_count <= capacity),
  CONSTRAINT promotion_window_is_valid CHECK (ends_at > starts_at),
  CONSTRAINT promotion_end_is_in_future CHECK (ends_at > created_at)
);

CREATE INDEX promotions_expiration_idx ON promotions (ends_at, uuid);

COMMIT;
