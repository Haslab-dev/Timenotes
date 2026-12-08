import bcrypt from 'bcryptjs'
import {
  decryptSecret,
  encryptSecret,
  generateMcpToken,
  hashPassword,
  sha256Hex,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './_lib/auth'
import { errorJson, HttpError, json, parseCookie, readJsonBody } from './_lib/http'
import { deleteEntityVector, hybridSearch, syncEntityVector } from './_lib/search'
import type { AuthUser, Env, PagesContext } from './_lib/types'

const SESSION_COOKIE = 'tn_session'

function getAuthSecret(env: Env): string {
  return env.AUTH_SECRET || 'dev-insecure-secret-change-in-production'
}

async function authenticateRequest(request: Request, env: Env): Promise<AuthUser | null> {
  const authHeader = request.headers.get('Authorization')
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null
  const cookieToken = parseCookie(request.headers.get('Cookie'), SESSION_COOKIE)
  const token = bearer || cookieToken
  if (!token) return null

  const payload = await verifySessionToken(token, getAuthSecret(env))
  if (!payload) return null
  return { id: payload.sub, email: payload.email, name: payload.name }
}

function sessionCookieHeader(token: string, maxAgeSeconds: number): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`
}

function makeSlug(title: string, id: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  const shortId = id.slice(0, 8)
  return base ? `${base}-${shortId}` : shortId
}

export async function allocateNextIssueKey(
  env: Env,
  userId: string,
  projectId: string | null | undefined
): Promise<string> {
  if (projectId) {
    const updated = await env.DB.prepare(
      `UPDATE projects
       SET issue_counter = issue_counter + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ? AND user_id = ?
       RETURNING project_key, issue_counter`
    )
      .bind(projectId, userId)
      .first<{ project_key: string; issue_counter: number }>()

    if (updated) {
      return `${updated.project_key}-${updated.issue_counter}`
    }
  }

  const countRow = await env.DB.prepare(
    `SELECT COUNT(*) AS cnt FROM issues WHERE user_id = ? AND issue_key LIKE 'INBOX-%'`
  )
    .bind(userId)
    .first<{ cnt: number }>()
  return `INBOX-${(countRow?.cnt ?? 0) + 1}`
}

export async function allocateNextDocKey(
  env: Env,
  userId: string,
  projectId: string | null | undefined
): Promise<string> {
  if (projectId) {
    const updated = await env.DB.prepare(
      `UPDATE projects
       SET doc_counter = doc_counter + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ? AND user_id = ?
       RETURNING project_key, doc_counter`
    )
      .bind(projectId, userId)
      .first<{ project_key: string; doc_counter: number }>()

    if (updated) {
      return `${updated.project_key}-DOC-${updated.doc_counter}`
    }
  }

  const countRow = await env.DB.prepare(
    `SELECT COUNT(*) AS cnt FROM documents WHERE user_id = ? AND doc_key LIKE 'PERS-DOC-%'`
  )
    .bind(userId)
    .first<{ cnt: number }>()
  return `PERS-DOC-${(countRow?.cnt ?? 0) + 1}`
}

export const onRequest: (context: PagesContext) => Promise<Response> = async (context) => {
  const { request, env } = context
  const url = new URL(request.url)
  const path = url.pathname.replace(/^\/api/, '') || '/'
  const method = request.method.toUpperCase()

  try {
    if (path === '/health' && method === 'GET') {
      return json({ ok: true, engine: 'd1', timestamp: new Date().toISOString() })
    }

    // Auth endpoints
    if (path === '/auth/register' && method === 'POST') {
      const body = await readJsonBody<{ email: string; name: string; password: string }>(request)
      const email = body.email?.trim().toLowerCase()
      const name = body.name?.trim()
      if (!email || !name || !body.password || body.password.length < 6) {
        return errorJson('Valid email, name, and password (min 6 chars) are required', 400)
      }

      const existing = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).first()
      if (existing) {
        return errorJson('Email already registered', 409)
      }

      const id = crypto.randomUUID()
      const passwordHash = await hashPassword(body.password)
      await env.DB.prepare(`INSERT INTO users (id, email, name, password_hash) VALUES (?, ?, ?, ?)`)
        .bind(id, email, name, passwordHash)
        .run()

      const token = await signSessionToken({ sub: id, email, name }, getAuthSecret(env))
      return json(
        { user: { id, email, name }, token },
        201,
        { 'Set-Cookie': sessionCookieHeader(token, 60 * 60 * 24 * 7) }
      )
    }

    if (path === '/auth/login' && method === 'POST') {
      const body = await readJsonBody<{ email: string; password: string }>(request)
      const email = body.email?.trim().toLowerCase()
      if (!email || !body.password) {
        return errorJson('Email and password are required', 400)
      }

      const user = await env.DB.prepare(
        `SELECT id, email, name, password_hash FROM users WHERE email = ?`
      )
        .bind(email)
        .first<{ id: string; email: string; name: string; password_hash: string }>()

      if (!user) {
        return errorJson('Invalid email or password', 401)
      }

      const isLegacyBcrypt =
        user.password_hash.startsWith('$2a$') ||
        user.password_hash.startsWith('$2b$') ||
        user.password_hash.startsWith('$2y$')

      const passwordValid = isLegacyBcrypt
        ? await bcrypt.compare(body.password, user.password_hash)
        : await verifyPassword(body.password, user.password_hash)

      if (!passwordValid) {
        return errorJson('Invalid email or password', 401)
      }

      if (isLegacyBcrypt) {
        const upgradedHash = await hashPassword(body.password)
        context.waitUntil(
          env.DB.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`)
            .bind(upgradedHash, user.id)
            .run()
        )
      }

      const token = await signSessionToken(
        { sub: user.id, email: user.email, name: user.name },
        getAuthSecret(env)
      )
      return json(
        { user: { id: user.id, email: user.email, name: user.name }, token },
        200,
        { 'Set-Cookie': sessionCookieHeader(token, 60 * 60 * 24 * 7) }
      )
    }

    if (path === '/auth/logout' && method === 'POST') {
      return json({ ok: true }, 200, { 'Set-Cookie': sessionCookieHeader('', 0) })
    }

    // Protected routes
    const user = await authenticateRequest(request, env)
    if (!user) {
      return errorJson('Unauthorized', 401)
    }

    if (path === '/auth/me' && method === 'GET') {
      return json({ user })
    }

    // Projects / Spaces
    if (path === '/projects' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT id, user_id, project_key, name, description, color, issue_counter, doc_counter, sort_order, mcp_visibility, created_at, updated_at
         FROM projects WHERE user_id = ? ORDER BY sort_order ASC, name ASC`
      )
        .bind(user.id)
        .all()
      return json({ projects: rows.results })
    }

    if (path === '/projects/reorder' && method === 'POST') {
      const body = await readJsonBody<{ orderedIds: string[] }>(request)
      if (!Array.isArray(body.orderedIds) || body.orderedIds.length === 0) {
        return errorJson('orderedIds array is required', 400)
      }
      const stmts = body.orderedIds.map((id, idx) =>
        env.DB.prepare(`UPDATE projects SET sort_order = ? WHERE id = ? AND user_id = ?`).bind(
          idx + 1,
          id,
          user.id
        )
      )
      await env.DB.batch(stmts)
      return json({ ok: true })
    }

    if (path === '/projects' && method === 'POST') {
      const body = await readJsonBody<{
        name: string
        projectKey: string
        description?: string
        color?: string
        mcpVisibility?: 'private' | 'mcp_enabled'
      }>(request)

      const key = body.projectKey?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
      if (!body.name?.trim() || !key) {
        return errorJson('Project name and alphanumeric projectKey are required', 400)
      }

      const id = crypto.randomUUID()
      const vis = body.mcpVisibility === 'mcp_enabled' ? 'mcp_enabled' : 'private'
      const maxSort = await env.DB.prepare(
        `SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM projects WHERE user_id = ?`
      )
        .bind(user.id)
        .first<{ max_sort: number }>()
      const sortOrder = (maxSort?.max_sort ?? 0) + 1

      await env.DB.prepare(
        `INSERT INTO projects (id, user_id, project_key, name, description, color, issue_counter, doc_counter, sort_order, mcp_visibility)
         VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`
      )
        .bind(
          id,
          user.id,
          key,
          body.name.trim(),
          body.description ?? null,
          body.color ?? '#1e3a8a',
          sortOrder,
          vis
        )
        .run()

      const created = await env.DB.prepare(`SELECT * FROM projects WHERE id = ?`).bind(id).first()
      return json({ project: created }, 201)
    }

    if (path.startsWith('/projects/') && method === 'PATCH') {
      const id = path.slice('/projects/'.length)
      const body = await readJsonBody<{
        name?: string
        projectKey?: string
        description?: string
        color?: string
        sortOrder?: number
        mcpVisibility?: 'private' | 'mcp_enabled'
      }>(request)

      const nextKey = body.projectKey
        ? body.projectKey.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
        : null

      await env.DB.prepare(
        `UPDATE projects
         SET name = COALESCE(?, name),
             project_key = COALESCE(?, project_key),
             description = COALESCE(?, description),
             color = COALESCE(?, color),
             sort_order = COALESCE(?, sort_order),
             mcp_visibility = COALESCE(?, mcp_visibility),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND user_id = ?`
      )
        .bind(
          body.name ?? null,
          nextKey,
          body.description ?? null,
          body.color ?? null,
          body.sortOrder ?? null,
          body.mcpVisibility ?? null,
          id,
          user.id
        )
        .run()

      // Cascade project visibility to child documents and issues (individual items can still be overridden manually)
      if (body.mcpVisibility) {
        await env.DB.batch([
          env.DB.prepare(
            `UPDATE documents SET mcp_visibility = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE project_id = ? AND user_id = ?`
          ).bind(body.mcpVisibility, id, user.id),
          env.DB.prepare(
            `UPDATE issues SET mcp_visibility = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE project_id = ? AND user_id = ?`
          ).bind(body.mcpVisibility, id, user.id),
        ])
      }

      const updated = await env.DB.prepare(`SELECT * FROM projects WHERE id = ? AND user_id = ?`)
        .bind(id, user.id)
        .first()
      return updated ? json({ project: updated }) : errorJson('Project not found', 404)
    }

    if (path.startsWith('/projects/') && method === 'DELETE') {
      const id = path.slice('/projects/'.length)
      await env.DB.prepare(`DELETE FROM projects WHERE id = ? AND user_id = ?`).bind(id, user.id).run()
      return json({ ok: true })
    }

    // Unified Documents
    if (path === '/documents' && method === 'GET') {
      const projectId = url.searchParams.get('projectId')
      const docType = url.searchParams.get('docType')
      const clauses = ['user_id = ?', 'is_archived = 0']
      const params: unknown[] = [user.id]

      if (projectId) {
        clauses.push('project_id = ?')
        params.push(projectId)
      }
      if (docType) {
        clauses.push('doc_type = ?')
        params.push(docType)
      }

      const rows = await env.DB.prepare(
        `SELECT * FROM documents WHERE ${clauses.join(' AND ')} ORDER BY sort_order ASC, updated_at DESC`
      )
        .bind(...params)
        .all()
      return json({ documents: rows.results })
    }

    if (path === '/documents' && method === 'POST') {
      const body = await readJsonBody<{
        title: string
        projectId?: string | null
        parentId?: string | null
        docType?: 'page' | 'book' | 'adr' | 'runbook' | 'markdown'
        content?: string
        blocksJson?: string | null
        icon?: string | null
        coverUrl?: string | null
        sortOrder?: number
        mcpVisibility?: 'private' | 'mcp_enabled'
      }>(request)

      if (!body.title?.trim()) {
        return errorJson('Document title is required', 400)
      }

      const id = crypto.randomUUID()
      const slug = makeSlug(body.title, id)
      const docKey = await allocateNextDocKey(env, user.id, body.projectId)
      const docType = body.docType ?? 'page'
      let vis: 'private' | 'mcp_enabled' = 'mcp_enabled'
      if (body.mcpVisibility) {
        vis = body.mcpVisibility === 'mcp_enabled' ? 'mcp_enabled' : 'private'
      } else if (body.parentId) {
        const parentDoc = await env.DB.prepare(
          `SELECT mcp_visibility FROM documents WHERE id = ? AND user_id = ?`
        )
          .bind(body.parentId, user.id)
          .first<{ mcp_visibility: 'private' | 'mcp_enabled' }>()
        if (parentDoc) vis = parentDoc.mcp_visibility
      } else if (body.projectId) {
        const proj = await env.DB.prepare(
          `SELECT mcp_visibility FROM projects WHERE id = ? AND user_id = ?`
        )
          .bind(body.projectId, user.id)
          .first<{ mcp_visibility: 'private' | 'mcp_enabled' }>()
        vis = proj ? proj.mcp_visibility : 'private'
      }
      const content = body.content ?? ''

      await env.DB.prepare(
        `INSERT INTO documents (id, user_id, project_id, parent_id, doc_key, title, slug, doc_type, content, blocks_json, icon, cover_url, sort_order, mcp_visibility)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          user.id,
          body.projectId ?? null,
          body.parentId ?? null,
          docKey,
          body.title.trim(),
          slug,
          docType,
          content,
          body.blocksJson ?? null,
          body.icon ?? null,
          body.coverUrl ?? null,
          body.sortOrder ?? 0,
          vis
        )
        .run()

      context.waitUntil(
        syncEntityVector(env, {
          userId: user.id,
          entityType: 'document',
          entityId: id,
          title: body.title.trim(),
          body: content,
          projectId: body.projectId,
          mcpVisibility: vis,
        })
      )

      const created = await env.DB.prepare(`SELECT * FROM documents WHERE id = ?`).bind(id).first()
      return json({ document: created }, 201)
    }

    if (path.startsWith('/documents/') && method === 'GET') {
      const idOrKey = decodeURIComponent(path.slice('/documents/'.length))
      const doc = await env.DB.prepare(
        `SELECT * FROM documents WHERE (id = ? OR doc_key = ?) AND user_id = ?`
      )
        .bind(idOrKey, idOrKey.toUpperCase(), user.id)
        .first()
      return doc ? json({ document: doc }) : errorJson('Document not found', 404)
    }

    if (path.startsWith('/documents/') && method === 'PATCH') {
      const id = path.slice('/documents/'.length)
      const existing = await env.DB.prepare(`SELECT * FROM documents WHERE id = ? AND user_id = ?`)
        .bind(id, user.id)
        .first<{
          id: string
          title: string
          content: string
          project_id: string | null
          mcp_visibility: 'private' | 'mcp_enabled'
        }>()

      if (!existing) return errorJson('Document not found', 404)

      const body = await readJsonBody<{
        title?: string
        projectId?: string | null
        parentId?: string | null
        docType?: 'page' | 'book' | 'adr' | 'runbook' | 'markdown'
        content?: string
        blocksJson?: string | null
        icon?: string | null
        coverUrl?: string | null
        sortOrder?: number
        mcpVisibility?: 'private' | 'mcp_enabled'
        isArchived?: boolean
      }>(request)

      const nextTitle = body.title?.trim() ?? existing.title
      const nextContent = body.content ?? existing.content
      const nextVis = body.mcpVisibility ?? existing.mcp_visibility

      await env.DB.prepare(
        `UPDATE documents
         SET title = ?,
             project_id = COALESCE(?, project_id),
             parent_id = COALESCE(?, parent_id),
             doc_type = COALESCE(?, doc_type),
             content = ?,
             blocks_json = COALESCE(?, blocks_json),
             icon = COALESCE(?, icon),
             cover_url = COALESCE(?, cover_url),
             sort_order = COALESCE(?, sort_order),
             mcp_visibility = ?,
             is_archived = COALESCE(?, is_archived),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND user_id = ?`
      )
        .bind(
          nextTitle,
          body.projectId === undefined ? null : body.projectId,
          body.parentId === undefined ? null : body.parentId,
          body.docType ?? null,
          nextContent,
          body.blocksJson === undefined ? null : body.blocksJson,
          body.icon === undefined ? null : body.icon,
          body.coverUrl === undefined ? null : body.coverUrl,
          body.sortOrder ?? null,
          nextVis,
          body.isArchived === undefined ? null : body.isArchived ? 1 : 0,
          id,
          user.id
        )
        .run()

      context.waitUntil(
        syncEntityVector(env, {
          userId: user.id,
          entityType: 'document',
          entityId: id,
          title: nextTitle,
          body: nextContent,
          projectId: body.projectId === undefined ? existing.project_id : body.projectId,
          mcpVisibility: nextVis,
        })
      )

      const updated = await env.DB.prepare(`SELECT * FROM documents WHERE id = ? AND user_id = ?`)
        .bind(id, user.id)
        .first()
      return json({ document: updated })
    }

    if (path.startsWith('/documents/') && method === 'DELETE') {
      const id = path.slice('/documents/'.length)
      await env.DB.prepare(`DELETE FROM documents WHERE id = ? AND user_id = ?`).bind(id, user.id).run()
      context.waitUntil(deleteEntityVector(env, 'document', id))
      return json({ ok: true })
    }

    // Jira-Style Issues
    if (path === '/issues' && method === 'GET') {
      const projectId = url.searchParams.get('projectId')
      const status = url.searchParams.get('status')
      const priority = url.searchParams.get('priority')

      const clauses = ['i.user_id = ?']
      const params: unknown[] = [user.id]
      if (projectId) {
        clauses.push('i.project_id = ?')
        params.push(projectId)
      }
      if (status) {
        clauses.push('i.status = ?')
        params.push(status)
      }
      if (priority) {
        clauses.push('i.priority = ?')
        params.push(priority)
      }

      const rows = await env.DB.prepare(
        `SELECT i.*, COALESCE((SELECT SUM(te.duration) FROM time_entries te WHERE te.issue_id = i.id), 0) AS total_logged_minutes
         FROM issues i
         WHERE ${clauses.join(' AND ')}
         ORDER BY i.updated_at DESC`
      )
        .bind(...params)
        .all()
      return json({ issues: rows.results })
    }

    if (path === '/issues' && method === 'POST') {
      const body = await readJsonBody<{
        title: string
        description?: string
        projectId?: string | null
        issueType?: 'epic' | 'story' | 'task' | 'bug'
        status?: 'backlog' | 'in_progress' | 'review' | 'done' | 'cancelled'
        priority?: 'low' | 'medium' | 'high' | 'urgent'
        labels?: string[]
        dueDate?: string | null
        dueTime?: string | null
        parentIssueId?: string | null
        mcpVisibility?: 'private' | 'mcp_enabled'
      }>(request)

      if (!body.title?.trim()) {
        return errorJson('Issue title is required', 400)
      }

      const id = crypto.randomUUID()
      const issueKey = await allocateNextIssueKey(env, user.id, body.projectId)
      let vis: 'private' | 'mcp_enabled' = 'mcp_enabled'
      if (body.mcpVisibility) {
        vis = body.mcpVisibility === 'mcp_enabled' ? 'mcp_enabled' : 'private'
      } else if (body.projectId) {
        const proj = await env.DB.prepare(
          `SELECT mcp_visibility FROM projects WHERE id = ? AND user_id = ?`
        )
          .bind(body.projectId, user.id)
          .first<{ mcp_visibility: 'private' | 'mcp_enabled' }>()
        vis = proj ? proj.mcp_visibility : 'private'
      }
      const status = body.status ?? 'backlog'
      const completedAt = status === 'done' ? new Date().toISOString() : null

      await env.DB.prepare(
        `INSERT INTO issues (id, user_id, project_id, issue_key, issue_type, title, description, status, priority, labels_json, due_date, due_time, parent_issue_id, mcp_visibility, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          user.id,
          body.projectId ?? null,
          issueKey,
          body.issueType ?? 'task',
          body.title.trim(),
          body.description ?? '',
          status,
          body.priority ?? 'medium',
          JSON.stringify(body.labels ?? []),
          body.dueDate ?? null,
          body.dueTime ?? null,
          body.parentIssueId ?? null,
          vis,
          completedAt
        )
        .run()

      context.waitUntil(
        syncEntityVector(env, {
          userId: user.id,
          entityType: 'issue',
          entityId: id,
          title: `${issueKey}: ${body.title.trim()}`,
          body: body.description ?? '',
          projectId: body.projectId,
          mcpVisibility: vis,
        })
      )

      const created = await env.DB.prepare(`SELECT * FROM issues WHERE id = ?`).bind(id).first()
      return json({ issue: created }, 201)
    }

    if (path.startsWith('/issues/') && method === 'GET') {
      const idOrKey = decodeURIComponent(path.slice('/issues/'.length))
      const issue = await env.DB.prepare(
        `SELECT * FROM issues WHERE (id = ? OR issue_key = ?) AND user_id = ?`
      )
        .bind(idOrKey, idOrKey.toUpperCase(), user.id)
        .first<{ id: string }>()

      if (!issue) return errorJson('Issue not found', 404)

      const [links, worklogs] = await Promise.all([
        env.DB.prepare(`SELECT * FROM issue_links WHERE source_issue_id = ? OR target_issue_id = ?`)
          .bind(issue.id, issue.id)
          .all(),
        env.DB.prepare(`SELECT * FROM time_entries WHERE issue_id = ? ORDER BY start_time DESC`)
          .bind(issue.id)
          .all(),
      ])

      return json({ issue, links: links.results, worklogs: worklogs.results })
    }

    if (path.startsWith('/issues/') && method === 'PATCH') {
      const idOrKey = decodeURIComponent(path.slice('/issues/'.length))
      const existing = await env.DB.prepare(
        `SELECT * FROM issues WHERE (id = ? OR issue_key = ?) AND user_id = ?`
      )
        .bind(idOrKey, idOrKey.toUpperCase(), user.id)
        .first<{
          id: string
          issue_key: string
          title: string
          description: string
          project_id: string | null
          mcp_visibility: 'private' | 'mcp_enabled'
          status: string
        }>()

      if (!existing) return errorJson('Issue not found', 404)

      const body = await readJsonBody<{
        title?: string
        description?: string
        issueType?: 'epic' | 'story' | 'task' | 'bug'
        status?: 'backlog' | 'in_progress' | 'review' | 'done' | 'cancelled'
        priority?: 'low' | 'medium' | 'high' | 'urgent'
        labels?: string[]
        dueDate?: string | null
        dueTime?: string | null
        mcpVisibility?: 'private' | 'mcp_enabled'
      }>(request)

      const nextTitle = body.title?.trim() ?? existing.title
      const nextDesc = body.description ?? existing.description
      const nextStatus = body.status ?? existing.status
      const nextVis = body.mcpVisibility ?? existing.mcp_visibility
      const completedAt =
        nextStatus === 'done' && existing.status !== 'done' ? new Date().toISOString() : null

      await env.DB.prepare(
        `UPDATE issues
         SET title = ?,
             description = ?,
             issue_type = COALESCE(?, issue_type),
             status = ?,
             priority = COALESCE(?, priority),
             labels_json = COALESCE(?, labels_json),
             due_date = COALESCE(?, due_date),
             due_time = COALESCE(?, due_time),
             mcp_visibility = ?,
             completed_at = COALESCE(?, completed_at),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND user_id = ?`
      )
        .bind(
          nextTitle,
          nextDesc,
          body.issueType ?? null,
          nextStatus,
          body.priority ?? null,
          body.labels ? JSON.stringify(body.labels) : null,
          body.dueDate === undefined ? null : body.dueDate,
          body.dueTime === undefined ? null : body.dueTime,
          nextVis,
          completedAt,
          existing.id,
          user.id
        )
        .run()

      context.waitUntil(
        syncEntityVector(env, {
          userId: user.id,
          entityType: 'issue',
          entityId: existing.id,
          title: `${existing.issue_key}: ${nextTitle}`,
          body: nextDesc,
          projectId: existing.project_id,
          mcpVisibility: nextVis,
        })
      )

      const updated = await env.DB.prepare(`SELECT * FROM issues WHERE id = ?`).bind(existing.id).first()
      return json({ issue: updated })
    }

    if (path.startsWith('/issues/') && method === 'DELETE') {
      const id = path.slice('/issues/'.length)
      await env.DB.prepare(`DELETE FROM issues WHERE id = ? AND user_id = ?`).bind(id, user.id).run()
      context.waitUntil(deleteEntityVector(env, 'issue', id))
      return json({ ok: true })
    }

    // Issue Links
    if (path === '/issue-links' && method === 'POST') {
      const body = await readJsonBody<{
        sourceIssueId: string
        targetIssueId?: string
        targetDocumentId?: string
        linkType: 'blocks' | 'blocked_by' | 'relates_to' | 'duplicates' | 'documents'
      }>(request)

      if (!body.sourceIssueId || (!body.targetIssueId && !body.targetDocumentId)) {
        return errorJson('sourceIssueId and either targetIssueId or targetDocumentId are required', 400)
      }

      const id = crypto.randomUUID()
      await env.DB.prepare(
        `INSERT INTO issue_links (id, user_id, source_issue_id, target_issue_id, target_document_id, link_type)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          user.id,
          body.sourceIssueId,
          body.targetIssueId ?? null,
          body.targetDocumentId ?? null,
          body.linkType
        )
        .run()

      const created = await env.DB.prepare(`SELECT * FROM issue_links WHERE id = ?`).bind(id).first()
      return json({ link: created }, 201)
    }

    if (path.startsWith('/issue-links/') && method === 'DELETE') {
      const id = path.slice('/issue-links/'.length)
      await env.DB.prepare(`DELETE FROM issue_links WHERE id = ? AND user_id = ?`).bind(id, user.id).run()
      return json({ ok: true })
    }

    // Worklogs (Time Entries)
    if (path === '/worklogs' && method === 'GET') {
      const issueId = url.searchParams.get('issueId')
      const projectId = url.searchParams.get('projectId')
      const clauses = ['te.user_id = ?']
      const params: unknown[] = [user.id]

      if (issueId) {
        clauses.push('te.issue_id = ?')
        params.push(issueId)
      }
      if (projectId) {
        clauses.push('te.project_id = ?')
        params.push(projectId)
      }

      const rows = await env.DB.prepare(
        `SELECT te.*, i.issue_key, i.title AS issue_title, p.name AS project_name, p.project_key
         FROM time_entries te
         LEFT JOIN issues i ON i.id = te.issue_id
         LEFT JOIN projects p ON p.id = te.project_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY te.start_time DESC
         LIMIT 200`
      )
        .bind(...params)
        .all()
      return json({ worklogs: rows.results })
    }

    if (path === '/worklogs' && method === 'POST') {
      const body = await readJsonBody<{
        projectId: string
        issueId?: string | null
        documentId?: string | null
        description?: string
        startTime: string
        endTime: string
        duration: number
      }>(request)

      if (!body.projectId || !body.startTime || !body.endTime || !Number.isFinite(body.duration)) {
        return errorJson('projectId, startTime, endTime, and duration are required', 400)
      }

      const id = crypto.randomUUID()
      await env.DB.prepare(
        `INSERT INTO time_entries (id, user_id, project_id, issue_id, document_id, description, start_time, end_time, duration)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          user.id,
          body.projectId,
          body.issueId ?? null,
          body.documentId ?? null,
          body.description ?? null,
          body.startTime,
          body.endTime,
          Math.max(1, Math.round(body.duration))
        )
        .run()

      const created = await env.DB.prepare(`SELECT * FROM time_entries WHERE id = ?`).bind(id).first()
      return json({ worklog: created }, 201)
    }

    if (path.startsWith('/worklogs/') && method === 'GET') {
      const id = path.slice('/worklogs/'.length)
      const row = await env.DB.prepare(
        `SELECT te.*, i.issue_key, i.title AS issue_title, p.name AS project_name, p.project_key
         FROM time_entries te
         LEFT JOIN issues i ON i.id = te.issue_id
         LEFT JOIN projects p ON p.id = te.project_id
         WHERE te.id = ? AND te.user_id = ?`
      )
        .bind(id, user.id)
        .first()
      return row ? json({ worklog: row }) : errorJson('Worklog not found', 404)
    }

    if (path.startsWith('/worklogs/') && method === 'PATCH') {
      const id = path.slice('/worklogs/'.length)
      const body = await readJsonBody<{
        projectId?: string
        issueId?: string | null
        description?: string
        startTime?: string
        endTime?: string
        duration?: number
      }>(request)

      await env.DB.prepare(
        `UPDATE time_entries
         SET project_id = COALESCE(?, project_id),
             issue_id = COALESCE(?, issue_id),
             description = COALESCE(?, description),
             start_time = COALESCE(?, start_time),
             end_time = COALESCE(?, end_time),
             duration = COALESCE(?, duration),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND user_id = ?`
      )
        .bind(
          body.projectId ?? null,
          body.issueId === undefined ? null : body.issueId,
          body.description ?? null,
          body.startTime ?? null,
          body.endTime ?? null,
          body.duration !== undefined ? Math.max(1, Math.round(body.duration)) : null,
          id,
          user.id
        )
        .run()

      const updated = await env.DB.prepare(`SELECT * FROM time_entries WHERE id = ? AND user_id = ?`)
        .bind(id, user.id)
        .first()
      return updated ? json({ worklog: updated }) : errorJson('Worklog not found', 404)
    }

    if (path.startsWith('/worklogs/') && method === 'DELETE') {
      const id = path.slice('/worklogs/'.length)
      await env.DB.prepare(`DELETE FROM time_entries WHERE id = ? AND user_id = ?`).bind(id, user.id).run()
      return json({ ok: true })
    }

    // Comments (Issues & Documents)
    if (path === '/comments' && method === 'GET') {
      const entityType = url.searchParams.get('entityType')
      const entityId = url.searchParams.get('entityId')
      if (!entityType || !entityId) {
        return errorJson('entityType and entityId are required', 400)
      }
      const rows = await env.DB.prepare(
        `SELECT * FROM comments
         WHERE user_id = ? AND entity_type = ? AND entity_id = ?
         ORDER BY created_at ASC`
      )
        .bind(user.id, entityType, entityId)
        .all()
      return json({ comments: rows.results })
    }

    if (path === '/comments' && method === 'POST') {
      const body = await readJsonBody<{
        entityType: 'issue' | 'document'
        entityId: string
        body: string
      }>(request)
      if (!body.entityType || !body.entityId || !body.body?.trim()) {
        return errorJson('entityType, entityId, and body are required', 400)
      }
      const id = crypto.randomUUID()
      await env.DB.prepare(
        `INSERT INTO comments (id, user_id, entity_type, entity_id, author_name, author_type, body)
         VALUES (?, ?, ?, ?, ?, 'user', ?)`
      )
        .bind(id, user.id, body.entityType, body.entityId, user.name, body.body.trim())
        .run()
      const created = await env.DB.prepare(`SELECT * FROM comments WHERE id = ?`).bind(id).first()
      return json({ comment: created }, 201)
    }

    if (path.startsWith('/comments/') && method === 'DELETE') {
      const id = path.slice('/comments/'.length)
      await env.DB.prepare(`DELETE FROM comments WHERE id = ? AND user_id = ?`)
        .bind(id, user.id)
        .run()
      return json({ ok: true })
    }

    // Private Password Manager (AES-GCM encrypted, never indexed or exposed to MCP)
    if (path === '/passwords' && method === 'GET') {
      const vaultKey = `${getAuthSecret(env)}:${user.id}`
      const rows = await env.DB.prepare(
        `SELECT id, user_id, name, url, username, password_encrypted, notes, created_at, updated_at
         FROM password_entries WHERE user_id = ? ORDER BY updated_at DESC`
      )
        .bind(user.id)
        .all<{
          id: string
          user_id: string
          name: string
          url: string | null
          username: string | null
          password_encrypted: string
          notes: string | null
          created_at: string
          updated_at: string
        }>()

      const passwords = await Promise.all(
        rows.results.map(async (r) => ({
          id: r.id,
          userId: r.user_id,
          name: r.name,
          url: r.url ?? undefined,
          username: r.username ?? undefined,
          password: await decryptSecret(r.password_encrypted, vaultKey).catch(() => ''),
          notes: r.notes ?? undefined,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }))
      )
      return json({ passwords })
    }

    if (path === '/passwords' && method === 'POST') {
      const body = await readJsonBody<{
        name: string
        url?: string
        username?: string
        password: string
        notes?: string
      }>(request)

      if (!body.name?.trim() || !body.password) {
        return errorJson('Name and password are required', 400)
      }

      const id = crypto.randomUUID()
      const vaultKey = `${getAuthSecret(env)}:${user.id}`
      const encrypted = await encryptSecret(body.password, vaultKey)

      await env.DB.prepare(
        `INSERT INTO password_entries (id, user_id, name, url, username, password_encrypted, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          user.id,
          body.name.trim(),
          body.url?.trim() || null,
          body.username?.trim() || null,
          encrypted,
          body.notes?.trim() || null
        )
        .run()

      const created = await env.DB.prepare(
        `SELECT id, user_id, name, url, username, notes, created_at, updated_at FROM password_entries WHERE id = ?`
      )
        .bind(id)
        .first<{
          id: string
          user_id: string
          name: string
          url: string | null
          username: string | null
          notes: string | null
          created_at: string
          updated_at: string
        }>()

      return json(
        {
          password: {
            id: created!.id,
            userId: created!.user_id,
            name: created!.name,
            url: created!.url ?? undefined,
            username: created!.username ?? undefined,
            password: body.password,
            notes: created!.notes ?? undefined,
            createdAt: created!.created_at,
            updatedAt: created!.updated_at,
          },
        },
        201
      )
    }

    if (path.startsWith('/passwords/') && method === 'PATCH') {
      const id = path.slice('/passwords/'.length)
      const body = await readJsonBody<{
        name?: string
        url?: string
        username?: string
        password?: string
        notes?: string
      }>(request)

      const vaultKey = `${getAuthSecret(env)}:${user.id}`
      const nextEncrypted =
        body.password !== undefined && body.password !== ''
          ? await encryptSecret(body.password, vaultKey)
          : null

      await env.DB.prepare(
        `UPDATE password_entries
         SET name = COALESCE(?, name),
             url = COALESCE(?, url),
             username = COALESCE(?, username),
             password_encrypted = COALESCE(?, password_encrypted),
             notes = COALESCE(?, notes),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ? AND user_id = ?`
      )
        .bind(
          body.name?.trim() ?? null,
          body.url === undefined ? null : body.url.trim() || null,
          body.username === undefined ? null : body.username.trim() || null,
          nextEncrypted,
          body.notes === undefined ? null : body.notes.trim() || null,
          id,
          user.id
        )
        .run()

      const row = await env.DB.prepare(
        `SELECT id, user_id, name, url, username, password_encrypted, notes, created_at, updated_at
         FROM password_entries WHERE id = ? AND user_id = ?`
      )
        .bind(id, user.id)
        .first<{
          id: string
          user_id: string
          name: string
          url: string | null
          username: string | null
          password_encrypted: string
          notes: string | null
          created_at: string
          updated_at: string
        }>()

      if (!row) return errorJson('Password entry not found', 404)
      return json({
        password: {
          id: row.id,
          userId: row.user_id,
          name: row.name,
          url: row.url ?? undefined,
          username: row.username ?? undefined,
          password: await decryptSecret(row.password_encrypted, vaultKey).catch(() => ''),
          notes: row.notes ?? undefined,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        },
      })
    }

    if (path.startsWith('/passwords/') && method === 'DELETE') {
      const id = path.slice('/passwords/'.length)
      await env.DB.prepare(`DELETE FROM password_entries WHERE id = ? AND user_id = ?`)
        .bind(id, user.id)
        .run()
      return json({ ok: true })
    }

    // Hybrid Search
    if (path === '/search' && method === 'GET') {
      const query = url.searchParams.get('q') ?? ''
      const projectId = url.searchParams.get('projectId') ?? undefined
      const docType = url.searchParams.get('docType') ?? undefined
      const results = await hybridSearch(env, { userId: user.id, query, projectId, docType })
      return json({ results })
    }

    // MCP Tokens & Audit Logs
    if (path === '/mcp-tokens' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT id, name, token_prefix, scopes_json, project_keys_json, last_used_at, expires_at, revoked_at, created_at
         FROM mcp_tokens WHERE user_id = ? ORDER BY created_at DESC`
      )
        .bind(user.id)
        .all()
      return json({ tokens: rows.results })
    }

    if (path === '/mcp-tokens' && method === 'POST') {
      const body = await readJsonBody<{
        name: string
        scopes?: string[]
        projectKeys?: string[]
      }>(request)

      if (!body.name?.trim()) {
        return errorJson('Token name is required', 400)
      }

      const id = crypto.randomUUID()
      const { rawToken, prefix } = generateMcpToken()
      const tokenHash = await sha256Hex(rawToken)
      const scopes = body.scopes?.length ? body.scopes : ['read']
      const projectKeys = body.projectKeys?.length ? body.projectKeys : ['*']

      await env.DB.prepare(
        `INSERT INTO mcp_tokens (id, user_id, name, token_hash, token_prefix, scopes_json, project_keys_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(id, user.id, body.name.trim(), tokenHash, prefix, JSON.stringify(scopes), JSON.stringify(projectKeys))
        .run()

      return json({ id, name: body.name.trim(), prefix, rawToken, scopes, projectKeys }, 201)
    }

    if (path.startsWith('/mcp-tokens/') && method === 'DELETE') {
      const id = path.slice('/mcp-tokens/'.length)
      await env.DB.prepare(
        `UPDATE mcp_tokens SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND user_id = ?`
      )
        .bind(id, user.id)
        .run()
      return json({ ok: true })
    }

    if (path === '/mcp-audit-logs' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT * FROM mcp_audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`
      )
        .bind(user.id)
        .all()
      return json({ logs: rows.results })
    }

    // R2 Direct Upload
    if (path === '/uploads' && method === 'POST') {
      if (!env.IMAGES) {
        return errorJson('R2 IMAGES bucket is not configured', 501)
      }
      const formData = await request.formData()
      const file = formData.get('file')
      if (!(file instanceof File)) {
        return errorJson('Missing file field', 400)
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const key = `workspace/${user.id}/${Date.now()}-${safeName}`
      await env.IMAGES.put(key, await file.arrayBuffer(), {
        httpMetadata: { contentType: file.type || 'application/octet-stream' },
      })
      return json({ key, url: `/images/${key}` }, 201)
    }

    return errorJson('Not Found', 404)
  } catch (err) {
    if (err instanceof HttpError) {
      return errorJson(err.message, err.status)
    }
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return errorJson(message, 500)
  }
}
