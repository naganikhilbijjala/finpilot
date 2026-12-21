-- Each user's own SnapTrade Personal API key, so friends can track their own
-- brokerage accounts. The key is encrypted by the server (AES-256-GCM, key in
-- the BROKERAGE_ENCRYPTION_KEY environment variable, never in the database)
-- before it is stored here; this table only ever holds ciphertext.
CREATE TABLE IF NOT EXISTS brokerage_credentials (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  -- "v1.<iv>.<tag>.<ciphertext>" of {"clientId","consumerKey"}, bound to user_id.
  sealed TEXT NOT NULL,
  -- Last 4 characters of the client ID, so the settings page can say which key is saved.
  client_id_hint TEXT NOT NULL CHECK (char_length(client_id_hint) <= 4),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Row level security on with no policies: signed-in users can't read or write
-- this table at all, not even their own row. Only the server (service role)
-- touches it, after checking who is signed in.
ALTER TABLE brokerage_credentials ENABLE ROW LEVEL SECURITY;
