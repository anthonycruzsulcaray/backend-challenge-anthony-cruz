CREATE TABLE promotions (
  id UUID PRIMARY KEY,
  capacity BIGINT NOT NULL CHECK (capacity > 0),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT promotion_window_is_valid CHECK (ends_at > starts_at),
  CONSTRAINT promotion_end_is_in_future CHECK (ends_at > created_at)
);
