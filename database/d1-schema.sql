-- TimeNotes Unified D1 (SQLite) Schema
-- Unifies Notes, Books, Markdown Vault, Projects, Jira-style Issues, Worklogs, MCP Auth, and FTS5 Search.

PRAGMA foreign_keys = ON;

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 2. Spaces / Projects
CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    project_key TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    color TEXT NOT NULL DEFAULT '#1e3a8a',
    issue_counter INTEGER NOT NULL DEFAULT 0,
    doc_counter INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    mcp_visibility TEXT NOT NULL DEFAULT 'private' CHECK (mcp_visibility IN ('private', 'mcp_enabled')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, project_key)
);

CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_mcp_visibility ON projects(user_id, mcp_visibility);

-- 3. Unified Documents (merges notes, books, book_pages, markdown_docs)
CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    project_id TEXT,
    parent_id TEXT,
    doc_key TEXT,
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    doc_type TEXT NOT NULL DEFAULT 'page' CHECK (doc_type IN ('page', 'book', 'adr', 'runbook', 'markdown')),
    content TEXT NOT NULL DEFAULT '',
    blocks_json TEXT,
    icon TEXT,
    cover_url TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    mcp_visibility TEXT NOT NULL DEFAULT 'private' CHECK (mcp_visibility IN ('private', 'mcp_enabled')),
    is_archived INTEGER NOT NULL DEFAULT 0,
    legacy_source TEXT,
    legacy_id TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
    FOREIGN KEY (parent_id) REFERENCES documents(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);
CREATE INDEX IF NOT EXISTS idx_documents_project_id ON documents(project_id);
CREATE INDEX IF NOT EXISTS idx_documents_parent_id ON documents(parent_id);
CREATE INDEX IF NOT EXISTS idx_documents_doc_type ON documents(doc_type);
CREATE INDEX IF NOT EXISTS idx_documents_mcp_visibility ON documents(user_id, mcp_visibility);
CREATE INDEX IF NOT EXISTS idx_documents_updated_at ON documents(updated_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_user_doc_key ON documents(user_id, doc_key) WHERE doc_key IS NOT NULL;

-- 4. Jira-Style Issues (evolves tasks)
CREATE TABLE IF NOT EXISTS issues (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    project_id TEXT,
    issue_key TEXT NOT NULL,
    issue_type TEXT NOT NULL DEFAULT 'task' CHECK (issue_type IN ('epic', 'story', 'task', 'bug')),
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'backlog' CHECK (status IN ('backlog', 'in_progress', 'review', 'done', 'cancelled')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    labels_json TEXT NOT NULL DEFAULT '[]',
    due_date TEXT,
    due_time TEXT,
    parent_issue_id TEXT,
    reminder_minutes INTEGER,
    notified INTEGER NOT NULL DEFAULT 0,
    email_reminder_sent_at TEXT,
    email_due_sent_at TEXT,
    email_last_error TEXT,
    mcp_visibility TEXT NOT NULL DEFAULT 'private' CHECK (mcp_visibility IN ('private', 'mcp_enabled')),
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
    FOREIGN KEY (parent_issue_id) REFERENCES issues(id) ON DELETE SET NULL,
    UNIQUE(user_id, issue_key)
);

CREATE INDEX IF NOT EXISTS idx_issues_user_id ON issues(user_id);
CREATE INDEX IF NOT EXISTS idx_issues_project_id ON issues(project_id);
CREATE INDEX IF NOT EXISTS idx_issues_status ON issues(status);
CREATE INDEX IF NOT EXISTS idx_issues_priority ON issues(priority);
CREATE INDEX IF NOT EXISTS idx_issues_due_date ON issues(due_date);
CREATE INDEX IF NOT EXISTS idx_issues_parent_id ON issues(parent_issue_id);
CREATE INDEX IF NOT EXISTS idx_issues_mcp_visibility ON issues(user_id, mcp_visibility);

-- 5. Issue Links (Issue <-> Issue and Issue <-> Document)
CREATE TABLE IF NOT EXISTS issue_links (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    source_issue_id TEXT NOT NULL,
    target_issue_id TEXT,
    target_document_id TEXT,
    link_type TEXT NOT NULL CHECK (link_type IN ('blocks', 'blocked_by', 'relates_to', 'duplicates', 'documents')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (source_issue_id) REFERENCES issues(id) ON DELETE CASCADE,
    FOREIGN KEY (target_issue_id) REFERENCES issues(id) ON DELETE CASCADE,
    FOREIGN KEY (target_document_id) REFERENCES documents(id) ON DELETE CASCADE,
    CHECK (
        (target_issue_id IS NOT NULL AND target_document_id IS NULL) OR
        (target_issue_id IS NULL AND target_document_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_issue_links_source ON issue_links(source_issue_id);
CREATE INDEX IF NOT EXISTS idx_issue_links_target_issue ON issue_links(target_issue_id);
CREATE INDEX IF NOT EXISTS idx_issue_links_target_doc ON issue_links(target_document_id);

-- 6. Worklogs (evolves time_entries with native issue & document links)
CREATE TABLE IF NOT EXISTS time_entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    issue_id TEXT,
    document_id TEXT,
    description TEXT,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    duration INTEGER NOT NULL, -- Duration in minutes
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE SET NULL,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_time_entries_user_id ON time_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_project_id ON time_entries(project_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_issue_id ON time_entries(issue_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_document_id ON time_entries(document_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_start_time ON time_entries(start_time);

-- 7. Tags & Junctions
CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#334155',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, name)
);

CREATE TABLE IF NOT EXISTS time_entry_tags (
    time_entry_id TEXT NOT NULL,
    tag_name TEXT NOT NULL,
    user_id TEXT NOT NULL,
    PRIMARY KEY (time_entry_id, tag_name),
    FOREIGN KEY (time_entry_id) REFERENCES time_entries(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS document_tags (
    document_id TEXT NOT NULL,
    tag_name TEXT NOT NULL,
    user_id TEXT NOT NULL,
    PRIMARY KEY (document_id, tag_name),
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tags_user_id ON tags(user_id);
CREATE INDEX IF NOT EXISTS idx_time_entry_tags_entry ON time_entry_tags(time_entry_id);
CREATE INDEX IF NOT EXISTS idx_document_tags_doc ON document_tags(document_id);

-- 8. MCP Scoped Personal Access Tokens & Audit Log
CREATE TABLE IF NOT EXISTS mcp_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    token_prefix TEXT NOT NULL,
    scopes_json TEXT NOT NULL DEFAULT '["read"]',
    project_keys_json TEXT NOT NULL DEFAULT '["*"]',
    last_used_at TEXT,
    expires_at TEXT,
    revoked_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mcp_tokens_user_id ON mcp_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_mcp_tokens_hash ON mcp_tokens(token_hash);

CREATE TABLE IF NOT EXISTS mcp_audit_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_id TEXT,
    tool_name TEXT NOT NULL,
    resource_uri TEXT,
    arguments_summary TEXT,
    status TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'denied', 'error')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (token_id) REFERENCES mcp_tokens(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_mcp_audit_logs_user_id ON mcp_audit_logs(user_id, created_at);

-- 8b. Comments (on Issues and Documents)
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

-- 8c. Private Password Manager (never exposed to FTS5, Vectorize, or MCP)
CREATE TABLE IF NOT EXISTS password_entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    url TEXT,
    username TEXT,
    password_encrypted TEXT NOT NULL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_password_entries_user_id ON password_entries(user_id, updated_at);

-- 9. Semantic Vector Sync Tracking
CREATE TABLE IF NOT EXISTS vector_sync_status (
    entity_type TEXT NOT NULL CHECK (entity_type IN ('document', 'issue')),
    entity_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    synced_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (entity_type, entity_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 10. Full-Text Search (D1 FTS5)
CREATE VIRTUAL TABLE IF NOT EXISTS documents_fts USING fts5(
    id UNINDEXED,
    user_id UNINDEXED,
    title,
    content,
    tokenize = 'unicode61'
);

CREATE VIRTUAL TABLE IF NOT EXISTS issues_fts USING fts5(
    id UNINDEXED,
    user_id UNINDEXED,
    issue_key,
    title,
    description,
    tokenize = 'unicode61'
);

CREATE TRIGGER IF NOT EXISTS trg_documents_fts_insert AFTER INSERT ON documents BEGIN
    INSERT INTO documents_fts(id, user_id, title, content)
    VALUES (NEW.id, NEW.user_id, NEW.title, NEW.content);
END;

CREATE TRIGGER IF NOT EXISTS trg_documents_fts_update AFTER UPDATE OF title, content ON documents BEGIN
    DELETE FROM documents_fts WHERE id = OLD.id;
    INSERT INTO documents_fts(id, user_id, title, content)
    VALUES (NEW.id, NEW.user_id, NEW.title, NEW.content);
END;

CREATE TRIGGER IF NOT EXISTS trg_documents_fts_delete AFTER DELETE ON documents BEGIN
    DELETE FROM documents_fts WHERE id = OLD.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_issues_fts_insert AFTER INSERT ON issues BEGIN
    INSERT INTO issues_fts(id, user_id, issue_key, title, description)
    VALUES (NEW.id, NEW.user_id, NEW.issue_key, NEW.title, NEW.description);
END;

CREATE TRIGGER IF NOT EXISTS trg_issues_fts_update AFTER UPDATE OF issue_key, title, description ON issues BEGIN
    DELETE FROM issues_fts WHERE id = OLD.id;
    INSERT INTO issues_fts(id, user_id, issue_key, title, description)
    VALUES (NEW.id, NEW.user_id, NEW.issue_key, NEW.title, NEW.description);
END;

CREATE TRIGGER IF NOT EXISTS trg_issues_fts_delete AFTER DELETE ON issues BEGIN
    DELETE FROM issues_fts WHERE id = OLD.id;
END;
