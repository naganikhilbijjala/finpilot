-- Built Top investors reports (13F holdings plus copied returns), one row per
-- manager. Public data shared by all users, so the page can show every manager
-- from one read instead of rebuilding from SEC filings on each cold server.
-- Written only by the server (service role), read by signed-in users.
CREATE TABLE IF NOT EXISTS investor_reports (
  cik BIGINT PRIMARY KEY,
  -- Bumped in code when the report's shape changes; rows of another version are ignored.
  version INTEGER NOT NULL,
  report JSONB NOT NULL,
  built_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE investor_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Signed-in users can read investor reports"
  ON investor_reports
  FOR SELECT
  TO authenticated
  USING (true);
-- No insert/update/delete policies: only the service role (bypasses RLS) writes.
