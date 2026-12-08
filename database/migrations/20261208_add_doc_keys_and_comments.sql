-- Migration: Add Confluence/Jira-style doc_key to documents + doc_counter to projects + comments table

ALTER TABLE projects ADD COLUMN doc_counter INTEGER NOT NULL DEFAULT 0;
ALTER TABLE documents ADD COLUMN doc_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_user_doc_key ON documents(user_id, doc_key) WHERE doc_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('issue', 'document')),
    entity_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_type TEXT NOT NULL DEFAULT 'user' CHECK (author_type IN ('user', 'mcp_agent')),
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_comments_entity ON comments(entity_type, entity_id, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_user_id ON comments(user_id);

-- Backfill doc_key for all existing documents using project_key or PERS
UPDATE documents
SET doc_key = COALESCE(
    (SELECT p.project_key FROM projects p WHERE p.id = documents.project_id),
    'PERS'
) || '-DOC-' || (
    SELECT COUNT(*)
    FROM documents d2
    WHERE d2.user_id = documents.user_id
      AND COALESCE(d2.project_id, '') = COALESCE(documents.project_id, '')
      AND (d2.created_at < documents.created_at OR (d2.created_at = documents.created_at AND d2.id <= documents.id))
)
WHERE doc_key IS NULL;

-- Sync projects.doc_counter with backfilled document counts
UPDATE projects
SET doc_counter = (
    SELECT COUNT(*) FROM documents d WHERE d.project_id = projects.id
);
