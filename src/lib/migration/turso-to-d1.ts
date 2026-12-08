// Non-destructive Turso (SQLite) -> Cloudflare D1 transformation & SQL generator.
// Pure functions so every transformation rule is deterministic and unit-testable.

export interface LegacyUserRow {
  id: string
  email: string
  name: string
  password_hash: string
  created_at: string
  updated_at: string
}

export interface LegacyProjectRow {
  id: string
  user_id: string
  name: string
  description: string | null
  color: string
  created_at: string
  updated_at: string
}

export interface LegacyNoteRow {
  id: string
  user_id: string
  project_id: string | null
  title: string
  content: string
  created_at: string
  updated_at: string
}

export interface LegacyBookRow {
  id: string
  user_id: string
  title: string
  thumbnail: string | null
  created_at: string
  updated_at: string
}

export interface LegacyBookPageRow {
  id: string
  book_id: string
  title: string
  content: string
  page_number: number
  created_at: string
  updated_at: string
}

export interface LegacyMarkdownDocRow {
  id: string
  user_id: string
  project_id: string | null
  title: string
  content: string
  source: string
  file_key: string | null
  created_at: string
  updated_at: string
}

export interface LegacyTaskRow {
  id: string
  user_id: string
  title: string
  description: string | null
  due_date: string | null
  due_time: string | null
  priority: string
  status: string
  project_id: string | null
  completed_at: string | null
  reminder_minutes: number | null
  notified: number
  email_reminder_sent_at: string | null
  email_due_sent_at: string | null
  email_last_error: string | null
  created_at: string
  updated_at: string
}

export interface LegacyTimeEntryRow {
  id: string
  user_id: string
  project_id: string
  description: string | null
  start_time: string
  end_time: string
  duration: number
  created_at: string
  updated_at: string
}

export interface LegacyTagRow {
  id: string
  user_id: string
  name: string
  color: string
  created_at: string
}

export interface LegacyTimeEntryTagRow {
  time_entry_id: string
  tag_name: string
  user_id: string
}

export interface LegacyNoteTagRow {
  note_id: string
  tag_name: string
  user_id: string
}

export interface LegacyDump {
  users: LegacyUserRow[]
  projects: LegacyProjectRow[]
  notes: LegacyNoteRow[]
  books: LegacyBookRow[]
  book_pages: LegacyBookPageRow[]
  markdown_docs: LegacyMarkdownDocRow[]
  tasks: LegacyTaskRow[]
  time_entries: LegacyTimeEntryRow[]
  tags: LegacyTagRow[]
  time_entry_tags: LegacyTimeEntryTagRow[]
  note_tags: LegacyNoteTagRow[]
}

export interface D1MigrationStats {
  users: number
  projects: number
  documents: number
  issues: number
  timeEntries: number
  tags: number
  timeEntryTags: number
  documentTags: number
}

export function deriveProjectKey(name: string, usedKeys: Set<string>): string {
  const cleaned = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim()

  const words = cleaned.split(/\s+/).filter(Boolean)
  let base = ''

  if (words.length >= 2) {
    base = words
      .slice(0, 4)
      .map((w) => w[0])
      .join('')
  } else if (words.length === 1) {
    base = words[0].slice(0, 3)
  }

  if (base.length < 2) {
    base = (cleaned.replace(/\s+/g, '') || 'PRJ').slice(0, 3).padEnd(3, 'X')
  }

  let candidate = base
  let suffix = 2
  while (usedKeys.has(candidate)) {
    candidate = `${base}${suffix}`
    suffix += 1
  }
  usedKeys.add(candidate)
  return candidate
}

export function slugifyTitle(title: string, idSuffix: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  const shortId = idSuffix.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'doc'
  return base ? `${base}-${shortId}` : shortId
}

export function mapLegacyTaskStatus(status: string): string {
  switch (status) {
    case 'pending':
      return 'backlog'
    case 'in_progress':
      return 'in_progress'
    case 'completed':
      return 'done'
    case 'cancelled':
      return 'cancelled'
    default:
      return 'backlog'
  }
}

export function mapLegacyPriority(priority: string): string {
  if (priority === 'low' || priority === 'medium' || priority === 'high' || priority === 'urgent') {
    return priority
  }
  return 'medium'
}

export function sqlLiteral(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return 'NULL'
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : 'NULL'
  }
  return `'${value.replace(/'/g, "''")}'`
}

export function buildD1MigrationSql(dump: LegacyDump): { sql: string; stats: D1MigrationStats } {
  const statements: string[] = [
    '-- Non-destructive TimeNotes Turso -> D1 migration output',
    '-- All migrated projects and documents default to mcp_visibility = \'private\' for credential safety.',
  ]

  // 1. Users
  for (const u of dump.users) {
    statements.push(
      `INSERT OR IGNORE INTO users (id, email, name, password_hash, created_at, updated_at) VALUES (${sqlLiteral(u.id)}, ${sqlLiteral(u.email)}, ${sqlLiteral(u.name)}, ${sqlLiteral(u.password_hash)}, ${sqlLiteral(u.created_at)}, ${sqlLiteral(u.updated_at)});`
    )
  }

  // 2. Projects -> Spaces with unique project_key per user
  const keysByUser = new Map<string, Set<string>>()
  const projectKeyById = new Map<string, string>()
  const projectCounterById = new Map<string, number>()

  for (const p of dump.projects) {
    let used = keysByUser.get(p.user_id)
    if (!used) {
      used = new Set<string>(['INBOX'])
      keysByUser.set(p.user_id, used)
    }
    const key = deriveProjectKey(p.name, used)
    projectKeyById.set(p.id, key)
    projectCounterById.set(p.id, 0)
  }

  // Count tasks per project first so we can store accurate issue_counter
  const inboxCounterByUser = new Map<string, number>()
  const taskIssueKeys = new Map<string, string>()

  for (const t of dump.tasks) {
    if (t.project_id && projectKeyById.has(t.project_id)) {
      const next = (projectCounterById.get(t.project_id) ?? 0) + 1
      projectCounterById.set(t.project_id, next)
      taskIssueKeys.set(t.id, `${projectKeyById.get(t.project_id)}-${next}`)
    } else {
      const next = (inboxCounterByUser.get(t.user_id) ?? 0) + 1
      inboxCounterByUser.set(t.user_id, next)
      taskIssueKeys.set(t.id, `INBOX-${next}`)
    }
  }

  for (const p of dump.projects) {
    const key = projectKeyById.get(p.id)!
    const counter = projectCounterById.get(p.id) ?? 0
    statements.push(
      `INSERT OR IGNORE INTO projects (id, user_id, project_key, name, description, color, issue_counter, mcp_visibility, created_at, updated_at) VALUES (${sqlLiteral(p.id)}, ${sqlLiteral(p.user_id)}, ${sqlLiteral(key)}, ${sqlLiteral(p.name)}, ${sqlLiteral(p.description)}, ${sqlLiteral(p.color)}, ${counter}, 'private', ${sqlLiteral(p.created_at)}, ${sqlLiteral(p.updated_at)});`
    )
  }

  // 3. Documents (Notes, Books, Book Pages, Markdown Docs) - ALL default to 'private'
  let docCount = 0
  const bookUserMap = new Map<string, string>()

  for (const b of dump.books) {
    bookUserMap.set(b.id, b.user_id)
    const slug = slugifyTitle(b.title, b.id)
    statements.push(
      `INSERT OR IGNORE INTO documents (id, user_id, project_id, parent_id, title, slug, doc_type, content, blocks_json, cover_url, sort_order, mcp_visibility, is_archived, legacy_source, legacy_id, created_at, updated_at) VALUES (${sqlLiteral(b.id)}, ${sqlLiteral(b.user_id)}, NULL, NULL, ${sqlLiteral(b.title)}, ${sqlLiteral(slug)}, 'book', '', NULL, ${sqlLiteral(b.thumbnail)}, 0, 'private', 0, 'book', ${sqlLiteral(b.id)}, ${sqlLiteral(b.created_at)}, ${sqlLiteral(b.updated_at)});`
    )
    docCount += 1
  }

  for (const bp of dump.book_pages) {
    const ownerId = bookUserMap.get(bp.book_id)
    if (!ownerId) continue
    const slug = slugifyTitle(bp.title, bp.id)
    const isJson = bp.content.trim().startsWith('[') || bp.content.trim().startsWith('{')
    const blocksJson = isJson ? bp.content : null
    statements.push(
      `INSERT OR IGNORE INTO documents (id, user_id, project_id, parent_id, title, slug, doc_type, content, blocks_json, sort_order, mcp_visibility, is_archived, legacy_source, legacy_id, created_at, updated_at) VALUES (${sqlLiteral(bp.id)}, ${sqlLiteral(ownerId)}, NULL, ${sqlLiteral(bp.book_id)}, ${sqlLiteral(bp.title)}, ${sqlLiteral(slug)}, 'page', ${sqlLiteral(bp.content)}, ${sqlLiteral(blocksJson)}, ${bp.page_number}, 'private', 0, 'book_page', ${sqlLiteral(bp.id)}, ${sqlLiteral(bp.created_at)}, ${sqlLiteral(bp.updated_at)});`
    )
    docCount += 1
  }

  for (const n of dump.notes) {
    const slug = slugifyTitle(n.title, n.id)
    statements.push(
      `INSERT OR IGNORE INTO documents (id, user_id, project_id, parent_id, title, slug, doc_type, content, blocks_json, sort_order, mcp_visibility, is_archived, legacy_source, legacy_id, created_at, updated_at) VALUES (${sqlLiteral(n.id)}, ${sqlLiteral(n.user_id)}, ${sqlLiteral(n.project_id)}, NULL, ${sqlLiteral(n.title)}, ${sqlLiteral(slug)}, 'page', ${sqlLiteral(n.content)}, NULL, 0, 'private', 0, 'note', ${sqlLiteral(n.id)}, ${sqlLiteral(n.created_at)}, ${sqlLiteral(n.updated_at)});`
    )
    docCount += 1
  }

  for (const md of dump.markdown_docs) {
    const slug = slugifyTitle(md.title, md.id)
    statements.push(
      `INSERT OR IGNORE INTO documents (id, user_id, project_id, parent_id, title, slug, doc_type, content, blocks_json, sort_order, mcp_visibility, is_archived, legacy_source, legacy_id, created_at, updated_at) VALUES (${sqlLiteral(md.id)}, ${sqlLiteral(md.user_id)}, ${sqlLiteral(md.project_id)}, NULL, ${sqlLiteral(md.title)}, ${sqlLiteral(slug)}, 'markdown', ${sqlLiteral(md.content)}, NULL, 0, 'private', 0, 'markdown_doc', ${sqlLiteral(md.id)}, ${sqlLiteral(md.created_at)}, ${sqlLiteral(md.updated_at)});`
    )
    docCount += 1
  }

  // 4. Tasks -> Issues
  for (const t of dump.tasks) {
    const issueKey = taskIssueKeys.get(t.id)!
    const status = mapLegacyTaskStatus(t.status)
    const priority = mapLegacyPriority(t.priority)
    statements.push(
      `INSERT OR IGNORE INTO issues (id, user_id, project_id, issue_key, issue_type, title, description, status, priority, labels_json, due_date, due_time, reminder_minutes, notified, email_reminder_sent_at, email_due_sent_at, email_last_error, mcp_visibility, completed_at, created_at, updated_at) VALUES (${sqlLiteral(t.id)}, ${sqlLiteral(t.user_id)}, ${sqlLiteral(t.project_id)}, ${sqlLiteral(issueKey)}, 'task', ${sqlLiteral(t.title)}, ${sqlLiteral(t.description ?? '')}, ${sqlLiteral(status)}, ${sqlLiteral(priority)}, '[]', ${sqlLiteral(t.due_date)}, ${sqlLiteral(t.due_time)}, ${sqlLiteral(t.reminder_minutes)}, ${t.notified ? 1 : 0}, ${sqlLiteral(t.email_reminder_sent_at)}, ${sqlLiteral(t.email_due_sent_at)}, ${sqlLiteral(t.email_last_error)}, 'private', ${sqlLiteral(t.completed_at)}, ${sqlLiteral(t.created_at)}, ${sqlLiteral(t.updated_at)});`
    )
  }

  // 5. Time entries -> Worklogs (preserving all hours & timestamps)
  for (const te of dump.time_entries) {
    statements.push(
      `INSERT OR IGNORE INTO time_entries (id, user_id, project_id, issue_id, document_id, description, start_time, end_time, duration, created_at, updated_at) VALUES (${sqlLiteral(te.id)}, ${sqlLiteral(te.user_id)}, ${sqlLiteral(te.project_id)}, NULL, NULL, ${sqlLiteral(te.description)}, ${sqlLiteral(te.start_time)}, ${sqlLiteral(te.end_time)}, ${te.duration}, ${sqlLiteral(te.created_at)}, ${sqlLiteral(te.updated_at)});`
    )
  }

  // 6. Tags & junctions
  for (const tag of dump.tags) {
    statements.push(
      `INSERT OR IGNORE INTO tags (id, user_id, name, color, created_at) VALUES (${sqlLiteral(tag.id)}, ${sqlLiteral(tag.user_id)}, ${sqlLiteral(tag.name)}, ${sqlLiteral(tag.color)}, ${sqlLiteral(tag.created_at)});`
    )
  }

  for (const tet of dump.time_entry_tags) {
    statements.push(
      `INSERT OR IGNORE INTO time_entry_tags (time_entry_id, tag_name, user_id) VALUES (${sqlLiteral(tet.time_entry_id)}, ${sqlLiteral(tet.tag_name)}, ${sqlLiteral(tet.user_id)});`
    )
  }

  for (const nt of dump.note_tags) {
    statements.push(
      `INSERT OR IGNORE INTO document_tags (document_id, tag_name, user_id) VALUES (${sqlLiteral(nt.note_id)}, ${sqlLiteral(nt.tag_name)}, ${sqlLiteral(nt.user_id)});`
    )
  }

  return {
    sql: `${statements.join('\n')}\n`,
    stats: {
      users: dump.users.length,
      projects: dump.projects.length,
      documents: docCount,
      issues: dump.tasks.length,
      timeEntries: dump.time_entries.length,
      tags: dump.tags.length,
      timeEntryTags: dump.time_entry_tags.length,
      documentTags: dump.note_tags.length,
    },
  }
}
