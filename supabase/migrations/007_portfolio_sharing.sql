-- Consent-based sharing: a user can let the app's admin (OWNER_EMAIL) view
-- their portfolio, read-only, and stop at any time. No row means not shared.
CREATE TABLE IF NOT EXISTS portfolio_shares (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  -- The sharer's email when they turned sharing on, so the admin knows whose it is.
  email TEXT NOT NULL CHECK (char_length(email) <= 320),
  shared_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Every time the admin opens a shared portfolio. Shown to the sharer.
CREATE TABLE IF NOT EXISTS portfolio_share_views (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS portfolio_share_views_user ON portfolio_share_views (user_id, viewed_at DESC);

-- Row level security on with no policies: only the server (service role)
-- reads or writes these, after checking who is signed in.
ALTER TABLE portfolio_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE portfolio_share_views ENABLE ROW LEVEL SECURITY;
