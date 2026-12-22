-- Sharing with specific people: each row lets one person (by the email they
-- sign in with) view one user's portfolio, read-only. Rows in
-- portfolio_shares (from 007) still mean "shared with the admin"; the app
-- moves them into this table the next time their owner opens Sharing.
CREATE TABLE IF NOT EXISTS portfolio_share_grants (
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- The owner's email when they shared, so viewers know whose portfolio it is.
  owner_email TEXT NOT NULL CHECK (char_length(owner_email) <= 320),
  viewer_email TEXT NOT NULL CHECK (char_length(viewer_email) <= 320 AND viewer_email = lower(viewer_email)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (owner_id, viewer_email)
);
CREATE INDEX IF NOT EXISTS portfolio_share_grants_viewer ON portfolio_share_grants (viewer_email);

-- Who opened a shared portfolio. Null for visits logged before this migration (the admin).
ALTER TABLE portfolio_share_views ADD COLUMN IF NOT EXISTS viewer_email TEXT;

-- Row level security on with no policies: only the server (service role)
-- reads or writes it, after checking who is signed in.
ALTER TABLE portfolio_share_grants ENABLE ROW LEVEL SECURITY;
