CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);

CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL CHECK (owner_id IN ('maya', 'leo', 'nina')),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  content JSONB NOT NULL,
  preview TEXT NOT NULL DEFAULT '',
  word_count INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE shares (
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL CHECK (user_id IN ('maya', 'leo', 'nina')),
  role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
  PRIMARY KEY (document_id, user_id)
);

CREATE INDEX documents_workspace_updated ON documents(workspace_id, updated_at DESC);
CREATE INDEX shares_user_document ON shares(user_id, document_id);
