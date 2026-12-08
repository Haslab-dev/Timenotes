import { sha256Hex } from '../../../functions/api/_lib/auth'
import { hybridSearch } from '../../../functions/api/_lib/search'
import type { Env } from '../../../functions/api/_lib/types'

export interface VerifiedMcpToken {
  tokenId: string
  userId: string
  scopes: string[]
  projectKeys: string[]
}

export interface JsonRpcRequest {
  jsonrpc?: string
  id?: string | number | null
  method: string
  params?: Record<string, unknown>
}

export const MCP_TOOLS = [
  {
    name: 'search_knowledge',
    description: 'Search MCP-enabled TimeNotes documents and issues using hybrid FTS5 + semantic search.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        project_key: { type: 'string' },
        doc_type: { type: 'string', enum: ['page', 'book', 'adr', 'runbook', 'markdown'] },
      },
      required: ['query'],
    },
  },
  {
    name: 'list_issues',
    description: 'List MCP-enabled issues filtered by project_key, status, or priority.',
    inputSchema: {
      type: 'object',
      properties: {
        project_key: { type: 'string' },
        status: { type: 'string', enum: ['backlog', 'in_progress', 'review', 'done', 'cancelled'] },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
      },
    },
  },
  {
    name: 'get_issue',
    description: 'Get full details of an MCP-enabled issue by issue_key (e.g. HAS-12), including linked docs and worklogs.',
    inputSchema: {
      type: 'object',
      properties: { issue_key: { type: 'string' } },
      required: ['issue_key'],
    },
  },
  {
    name: 'list_documents',
    description: 'List MCP-enabled documents, notes, books, ADRs, and runbooks.',
    inputSchema: {
      type: 'object',
      properties: {
        project_key: { type: 'string' },
        doc_type: { type: 'string', enum: ['page', 'book', 'adr', 'runbook', 'markdown'] },
      },
    },
  },
  {
    name: 'get_document',
    description: 'Read the full Markdown content of an MCP-enabled document or note by its ID or doc_key (e.g. HAS-DOC-1).',
    inputSchema: {
      type: 'object',
      properties: { document_id: { type: 'string', description: 'Document UUID or doc_key (e.g. HAS-DOC-1)' } },
      required: ['document_id'],
    },
  },
  {
    name: 'list_comments',
    description: 'List comments on an MCP-enabled issue (e.g. HAS-1) or document (e.g. HAS-DOC-1).',
    inputSchema: {
      type: 'object',
      properties: {
        target_key_or_id: { type: 'string' },
        entity_type: { type: 'string', enum: ['issue', 'document'] },
      },
      required: ['target_key_or_id'],
    },
  },
  {
    name: 'add_comment',
    description: 'Add a comment to an MCP-enabled issue (e.g. HAS-1) or document (e.g. HAS-DOC-1).',
    inputSchema: {
      type: 'object',
      properties: {
        target_key_or_id: { type: 'string' },
        body: { type: 'string' },
        entity_type: { type: 'string', enum: ['issue', 'document'] },
      },
      required: ['target_key_or_id', 'body'],
    },
  },
  {
    name: 'list_schedule',
    description: 'List scheduled MCP-enabled issues/tasks with due_date between from_date and to_date (YYYY-MM-DD).',
    inputSchema: {
      type: 'object',
      properties: {
        from_date: { type: 'string' },
        to_date: { type: 'string' },
        project_key: { type: 'string' },
      },
    },
  },
  {
    name: 'create_issue',
    description: 'Create a new Jira-style issue or scheduled task in an MCP-enabled project.',
    inputSchema: {
      type: 'object',
      properties: {
        project_key: { type: 'string' },
        title: { type: 'string' },
        issue_type: { type: 'string', enum: ['epic', 'story', 'task', 'bug'] },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
        description: { type: 'string' },
        due_date: { type: 'string', description: 'YYYY-MM-DD' },
        due_time: { type: 'string', description: 'HH:MM' },
        labels: { type: 'array', items: { type: 'string' } },
      },
      required: ['project_key', 'title'],
    },
  },
  {
    name: 'update_issue_status',
    description: 'Update the workflow status of an MCP-enabled issue.',
    inputSchema: {
      type: 'object',
      properties: {
        issue_key: { type: 'string' },
        status: { type: 'string', enum: ['backlog', 'in_progress', 'review', 'done', 'cancelled'] },
      },
      required: ['issue_key', 'status'],
    },
  },
  {
    name: 'upsert_knowledge_doc',
    description: 'Create or update an MCP-enabled knowledge document, note, book page, ADR, or runbook.',
    inputSchema: {
      type: 'object',
      properties: {
        document_id: { type: 'string', description: 'Optional existing document ID to update' },
        project_key: { type: 'string', description: 'Optional project key; omit for Personal doc' },
        title: { type: 'string' },
        content: { type: 'string' },
        doc_type: { type: 'string', enum: ['page', 'book', 'adr', 'runbook', 'markdown'] },
        parent_id: { type: 'string' },
      },
      required: ['title', 'content'],
    },
  },
  {
    name: 'log_work',
    description: 'Log worklog minutes directly onto an MCP-enabled issue.',
    inputSchema: {
      type: 'object',
      properties: {
        issue_key: { type: 'string' },
        duration_minutes: { type: 'number' },
        note: { type: 'string' },
      },
      required: ['issue_key', 'duration_minutes'],
    },
  },
] as const

export async function verifyMcpPat(env: Env, rawToken: string): Promise<VerifiedMcpToken | null> {
  if (!rawToken.startsWith('tn_mcp_')) return null
  const tokenHash = await sha256Hex(rawToken)
  const row = await env.DB.prepare(
    `SELECT id, user_id, scopes_json, project_keys_json, expires_at, revoked_at
     FROM mcp_tokens WHERE token_hash = ?`
  )
    .bind(tokenHash)
    .first<{
      id: string
      user_id: string
      scopes_json: string
      project_keys_json: string
      expires_at: string | null
      revoked_at: string | null
    }>()

  if (!row || row.revoked_at) return null
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return null

  await env.DB.prepare(
    `UPDATE mcp_tokens SET last_used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  )
    .bind(row.id)
    .run()

  return {
    tokenId: row.id,
    userId: row.user_id,
    scopes: JSON.parse(row.scopes_json || '["read"]') as string[],
    projectKeys: JSON.parse(row.project_keys_json || '["*"]') as string[],
  }
}

export function isProjectAllowed(token: VerifiedMcpToken, projectKey?: string): boolean {
  if (token.projectKeys.includes('*')) return true
  if (!projectKey) return false
  return token.projectKeys.includes(projectKey.toUpperCase())
}

async function recordAuditLog(
  env: Env,
  token: VerifiedMcpToken,
  toolName: string,
  status: 'ok' | 'denied' | 'error',
  resourceUri?: string,
  args?: unknown
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO mcp_audit_logs (id, user_id, token_id, tool_name, resource_uri, arguments_summary, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      crypto.randomUUID(),
      token.userId,
      token.tokenId,
      toolName,
      resourceUri ?? null,
      args ? JSON.stringify(args).slice(0, 500) : null,
      status
    )
    .run()
    .catch(() => undefined)
}

export async function handleMcpJsonRpc(
  env: Env,
  token: VerifiedMcpToken,
  rpc: JsonRpcRequest
): Promise<Record<string, unknown>> {
  const id = rpc.id ?? null

  if (rpc.method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {}, resources: {}, prompts: {} },
        serverInfo: { name: 'timenotes-mcp-server', version: '1.0.0' },
      },
    }
  }

  if (rpc.method === 'tools/list') {
    return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } }
  }

  if (rpc.method === 'prompts/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        prompts: [
          {
            name: 'summarize_sprint',
            description: 'Summarize active issues and logged work hours for a project.',
            arguments: [{ name: 'project_key', required: true }],
          },
          {
            name: 'draft_adr_from_issue',
            description: 'Draft an Architecture Decision Record from an issue and its worklogs.',
            arguments: [{ name: 'issue_key', required: true }],
          },
        ],
      },
    }
  }

  if (rpc.method === 'prompts/get') {
    const name = String(rpc.params?.name ?? '')
    const args = (rpc.params?.arguments ?? {}) as Record<string, string>
    if (name === 'summarize_sprint') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: `Call list_issues(project_key="${args.project_key || ''}") and summarize progress, blockers, and total worklog hours.`,
              },
            },
          ],
        },
      }
    }
    if (name === 'draft_adr_from_issue') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: `Call get_issue(issue_key="${args.issue_key || ''}") and draft a concise ADR (Context, Decision, Consequences), then save it via upsert_knowledge_doc with doc_type="adr".`,
              },
            },
          ],
        },
      }
    }
  }

  if (rpc.method === 'resources/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        resourceTemplates: [
          {
            uriTemplate: 'timenotes://projects/{key}/issues/{issue_key}',
            name: 'TimeNotes Issue Resource',
            mimeType: 'application/json',
          },
          {
            uriTemplate: 'timenotes://docs/{id}',
            name: 'TimeNotes Knowledge Document',
            mimeType: 'text/markdown',
          },
        ],
      },
    }
  }

  if (rpc.method === 'resources/read') {
    const uri = String(rpc.params?.uri ?? '')
    if (!token.scopes.includes('read')) {
      await recordAuditLog(env, token, 'resources/read', 'denied', uri)
      return { jsonrpc: '2.0', id, error: { code: -32003, message: 'Token lacks read scope' } }
    }

    const docMatch = uri.match(/^timenotes:\/\/docs\/([^/]+)$/)
    if (docMatch) {
      const doc = await env.DB.prepare(
        `SELECT d.*, p.project_key FROM documents d
         LEFT JOIN projects p ON p.id = d.project_id
         WHERE d.id = ? AND d.user_id = ? AND d.mcp_visibility = 'mcp_enabled'`
      )
        .bind(docMatch[1], token.userId)
        .first<{ id: string; title: string; content: string; project_key: string | null }>()

      if (!doc || (doc.project_key && !isProjectAllowed(token, doc.project_key))) {
        await recordAuditLog(env, token, 'resources/read', 'denied', uri)
        return { jsonrpc: '2.0', id, error: { code: -32004, message: 'Document not found or private' } }
      }
      await recordAuditLog(env, token, 'resources/read', 'ok', uri)
      return {
        jsonrpc: '2.0',
        id,
        result: { contents: [{ uri, mimeType: 'text/markdown', text: `# ${doc.title}\n\n${doc.content}` }] },
      }
    }
  }

  if (rpc.method === 'tools/call') {
    const toolName = String(rpc.params?.name ?? '')
    const args = (rpc.params?.arguments ?? {}) as Record<string, unknown>

    const requiredScope =
      toolName === 'log_work'
        ? 'worklog'
        : toolName === 'create_issue' ||
            toolName === 'update_issue_status' ||
            toolName === 'upsert_knowledge_doc' ||
            toolName === 'add_comment'
          ? 'write'
          : 'read'

    if (!token.scopes.includes(requiredScope)) {
      await recordAuditLog(env, token, toolName, 'denied', undefined, args)
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32003, message: `Token lacks required "${requiredScope}" scope` },
      }
    }

    try {
      const result = await executeMcpTool(env, token, toolName, args)
      await recordAuditLog(env, token, toolName, 'ok', undefined, args)
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] },
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Tool execution error'
      await recordAuditLog(env, token, toolName, 'error', undefined, { error: message })
      return { jsonrpc: '2.0', id, error: { code: -32000, message } }
    }
  }

  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${rpc.method}` } }
}

function normalizeProjectKey(raw?: unknown): string | undefined {
  if (!raw) return undefined
  const key = String(raw).trim().toUpperCase()
  if (!key || key === 'PERSONAL' || key === 'PERS') return undefined
  return key
}

async function executeMcpTool(
  env: Env,
  token: VerifiedMcpToken,
  toolName: string,
  args: Record<string, unknown>
): Promise<unknown> {
  if (toolName === 'search_knowledge') {
    const query = String(args.query ?? '')
    const projectKey = args.project_key ? String(args.project_key).toUpperCase() : undefined
    if (projectKey && !isProjectAllowed(token, projectKey)) {
      throw new Error(`Access denied for project ${projectKey}`)
    }
    let projectId: string | undefined
    if (projectKey) {
      const p = await env.DB.prepare(
        `SELECT id FROM projects WHERE user_id = ? AND project_key = ? AND mcp_visibility = 'mcp_enabled'`
      )
        .bind(token.userId, projectKey)
        .first<{ id: string }>()
      if (!p) return []
      projectId = p.id
    }
    return hybridSearch(env, {
      userId: token.userId,
      query,
      projectId,
      docType: args.doc_type ? String(args.doc_type) : undefined,
      mcpOnly: true,
    })
  }

  if (toolName === 'list_documents') {
    const projectKey = normalizeProjectKey(args.project_key)
    if (projectKey && !isProjectAllowed(token, projectKey)) {
      throw new Error(`Access denied for project ${projectKey}`)
    }
    const clauses = [`d.user_id = ?`, `d.is_archived = 0`, `d.mcp_visibility = 'mcp_enabled'`]
    const params: unknown[] = [token.userId]
    if (projectKey) {
      clauses.push(`p.project_key = ?`)
      params.push(projectKey)
    }
    if (args.doc_type) {
      clauses.push(`d.doc_type = ?`)
      params.push(String(args.doc_type))
    }
    const rows = await env.DB.prepare(
      `SELECT d.id, d.doc_key, d.title, d.doc_type, d.parent_id, p.project_key, d.updated_at
       FROM documents d
       LEFT JOIN projects p ON p.id = d.project_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY d.updated_at DESC
       LIMIT 50`
    )
      .bind(...params)
      .all()
    return rows.results
  }

  if (toolName === 'get_document') {
    const docIdOrKey = String(args.document_id ?? '')
    const doc = await env.DB.prepare(
      `SELECT d.id, d.doc_key, d.title, d.doc_type, d.content, d.parent_id, p.project_key, d.updated_at
       FROM documents d
       LEFT JOIN projects p ON p.id = d.project_id
       WHERE (d.id = ? OR d.doc_key = ?) AND d.user_id = ? AND d.mcp_visibility = 'mcp_enabled'`
    )
      .bind(docIdOrKey, docIdOrKey.toUpperCase(), token.userId)
      .first<{ id: string; project_key: string | null }>()

    if (!doc || (doc.project_key && !isProjectAllowed(token, doc.project_key))) {
      throw new Error(`Document ${docIdOrKey} not found or not MCP-enabled`)
    }
    return doc
  }

  if (toolName === 'list_comments' || toolName === 'add_comment') {
    const target = String(args.target_key_or_id ?? '')
    const hintType = args.entity_type ? String(args.entity_type) : undefined
    let entityType: 'issue' | 'document' | null = null
    let entityId: string | null = null

    if (!hintType || hintType === 'issue') {
      const iss = await env.DB.prepare(
        `SELECT i.id, p.project_key FROM issues i
         LEFT JOIN projects p ON p.id = i.project_id
         WHERE (i.id = ? OR i.issue_key = ?) AND i.user_id = ? AND i.mcp_visibility = 'mcp_enabled'`
      )
        .bind(target, target.toUpperCase(), token.userId)
        .first<{ id: string; project_key: string | null }>()
      if (iss && (!iss.project_key || isProjectAllowed(token, iss.project_key))) {
        entityType = 'issue'
        entityId = iss.id
      }
    }

    if (!entityId && (!hintType || hintType === 'document')) {
      const doc = await env.DB.prepare(
        `SELECT d.id, p.project_key FROM documents d
         LEFT JOIN projects p ON p.id = d.project_id
         WHERE (d.id = ? OR d.doc_key = ?) AND d.user_id = ? AND d.mcp_visibility = 'mcp_enabled'`
      )
        .bind(target, target.toUpperCase(), token.userId)
        .first<{ id: string; project_key: string | null }>()
      if (doc && (!doc.project_key || isProjectAllowed(token, doc.project_key))) {
        entityType = 'document'
        entityId = doc.id
      }
    }

    if (!entityType || !entityId) {
      throw new Error(`Target ${target} not found or not MCP-enabled`)
    }

    if (toolName === 'list_comments') {
      const rows = await env.DB.prepare(
        `SELECT id, author_name, author_type, body, created_at
         FROM comments WHERE user_id = ? AND entity_type = ? AND entity_id = ?
         ORDER BY created_at ASC`
      )
        .bind(token.userId, entityType, entityId)
        .all()
      return rows.results
    }

    const bodyText = String(args.body ?? '').trim()
    if (!bodyText) throw new Error('Comment body is required')
    const id = crypto.randomUUID()
    await env.DB.prepare(
      `INSERT INTO comments (id, user_id, entity_type, entity_id, author_name, author_type, body)
       VALUES (?, ?, ?, ?, 'MCP Agent', 'mcp_agent', ?)`
    )
      .bind(id, token.userId, entityType, entityId, bodyText)
      .run()
    return { id, entity_type: entityType, entity_id: entityId, body: bodyText }
  }

  if (toolName === 'list_schedule') {
    const projectKey = args.project_key ? String(args.project_key).toUpperCase() : undefined
    if (projectKey && !isProjectAllowed(token, projectKey)) {
      throw new Error(`Access denied for project ${projectKey}`)
    }
    const clauses = [`i.user_id = ?`, `i.mcp_visibility = 'mcp_enabled'`, `i.due_date IS NOT NULL`]
    const params: unknown[] = [token.userId]
    if (projectKey) {
      clauses.push(`p.project_key = ?`)
      params.push(projectKey)
    }
    if (args.from_date) {
      clauses.push(`i.due_date >= ?`)
      params.push(String(args.from_date))
    }
    if (args.to_date) {
      clauses.push(`i.due_date <= ?`)
      params.push(String(args.to_date))
    }
    const rows = await env.DB.prepare(
      `SELECT i.issue_key, i.title, i.status, i.priority, i.due_date, i.due_time, p.project_key
       FROM issues i
       LEFT JOIN projects p ON p.id = i.project_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY i.due_date ASC, i.due_time ASC
       LIMIT 50`
    )
      .bind(...params)
      .all()
    return rows.results
  }

  if (toolName === 'list_issues') {
    const projectKey = args.project_key ? String(args.project_key).toUpperCase() : undefined
    if (projectKey && !isProjectAllowed(token, projectKey)) {
      throw new Error(`Access denied for project ${projectKey}`)
    }
    const clauses = [`i.user_id = ?`, `i.mcp_visibility = 'mcp_enabled'`]
    const params: unknown[] = [token.userId]
    if (projectKey) {
      clauses.push(`p.project_key = ?`)
      params.push(projectKey)
    }
    if (args.status) {
      clauses.push(`i.status = ?`)
      params.push(String(args.status))
    }
    if (args.priority) {
      clauses.push(`i.priority = ?`)
      params.push(String(args.priority))
    }
    const rows = await env.DB.prepare(
      `SELECT i.issue_key, i.issue_type, i.title, i.status, i.priority, i.due_date, p.project_key
       FROM issues i
       LEFT JOIN projects p ON p.id = i.project_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY i.updated_at DESC
       LIMIT 50`
    )
      .bind(...params)
      .all()
    return rows.results
  }

  if (toolName === 'get_issue') {
    const issueKey = String(args.issue_key ?? '').toUpperCase()
    const issue = await env.DB.prepare(
      `SELECT i.*, p.project_key FROM issues i
       LEFT JOIN projects p ON p.id = i.project_id
       WHERE i.issue_key = ? AND i.user_id = ? AND i.mcp_visibility = 'mcp_enabled'`
    )
      .bind(issueKey, token.userId)
      .first<{ id: string; project_key: string | null }>()

    if (!issue || (issue.project_key && !isProjectAllowed(token, issue.project_key))) {
      throw new Error(`Issue ${issueKey} not found or not MCP-enabled`)
    }
    const worklogs = await env.DB.prepare(
      `SELECT id, description, duration, start_time, end_time FROM time_entries WHERE issue_id = ? ORDER BY start_time DESC`
    )
      .bind(issue.id)
      .all()
    return { issue, worklogs: worklogs.results }
  }

  if (toolName === 'create_issue') {
    const projectKey = String(args.project_key ?? '').toUpperCase()
    if (!isProjectAllowed(token, projectKey)) {
      throw new Error(`Access denied for project ${projectKey}`)
    }
    const project = await env.DB.prepare(
      `UPDATE projects SET issue_counter = issue_counter + 1
       WHERE user_id = ? AND project_key = ? AND mcp_visibility = 'mcp_enabled'
       RETURNING id, project_key, issue_counter`
    )
      .bind(token.userId, projectKey)
      .first<{ id: string; project_key: string; issue_counter: number }>()

    if (!project) {
      throw new Error(`MCP-enabled project ${projectKey} not found`)
    }
    const id = crypto.randomUUID()
    const issueKey = `${project.project_key}-${project.issue_counter}`
    await env.DB.prepare(
      `INSERT INTO issues (id, user_id, project_id, issue_key, issue_type, title, description, status, priority, labels_json, due_date, due_time, mcp_visibility)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'backlog', ?, ?, ?, ?, 'mcp_enabled')`
    )
      .bind(
        id,
        token.userId,
        project.id,
        issueKey,
        String(args.issue_type ?? 'task'),
        String(args.title ?? 'Untitled'),
        String(args.description ?? ''),
        String(args.priority ?? 'medium'),
        JSON.stringify(Array.isArray(args.labels) ? args.labels : []),
        args.due_date ? String(args.due_date) : null,
        args.due_time ? String(args.due_time) : null
      )
      .run()
    return { id, issue_key: issueKey, due_date: args.due_date ?? null }
  }

  if (toolName === 'update_issue_status') {
    const issueKey = String(args.issue_key ?? '').toUpperCase()
    const status = String(args.status ?? '')
    const res = await env.DB.prepare(
      `UPDATE issues SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE issue_key = ? AND user_id = ? AND mcp_visibility = 'mcp_enabled'`
    )
      .bind(status, issueKey, token.userId)
      .run()
    return { updated: (res.meta?.changes ?? 0) > 0, issue_key: issueKey, status }
  }

  if (toolName === 'upsert_knowledge_doc') {
    const projectKey = normalizeProjectKey(args.project_key)
    if (projectKey && !isProjectAllowed(token, projectKey)) {
      throw new Error(`Access denied for project ${projectKey}`)
    }

    let projectId: string | null = null
    let docKeyPrefix = 'PERS'
    let nextDocNum = 1
    if (projectKey) {
      const project = await env.DB.prepare(
        `UPDATE projects SET doc_counter = doc_counter + 1
         WHERE user_id = ? AND project_key = ? AND mcp_visibility = 'mcp_enabled'
         RETURNING id, project_key, doc_counter`
      )
        .bind(token.userId, projectKey)
        .first<{ id: string; project_key: string; doc_counter: number }>()
      if (!project) {
        throw new Error(`MCP-enabled project ${projectKey} not found`)
      }
      projectId = project.id
      docKeyPrefix = project.project_key
      nextDocNum = project.doc_counter
    } else {
      const cnt = await env.DB.prepare(
        `SELECT COUNT(*) AS cnt FROM documents WHERE user_id = ? AND doc_key LIKE 'PERS-DOC-%'`
      )
        .bind(token.userId)
        .first<{ cnt: number }>()
      nextDocNum = (cnt?.cnt ?? 0) + 1
    }

    const title = String(args.title ?? 'Untitled')
    const content = String(args.content ?? '')
    const docId = args.document_id ? String(args.document_id) : undefined

    if (docId) {
      const res = await env.DB.prepare(
        `UPDATE documents
         SET title = ?, content = ?, doc_type = COALESCE(?, doc_type), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE (id = ? OR doc_key = ?) AND user_id = ? AND mcp_visibility = 'mcp_enabled'`
      )
        .bind(title, content, args.doc_type ? String(args.doc_type) : null, docId, docId.toUpperCase(), token.userId)
        .run()
      return { id: docId, title, updated: (res.meta?.changes ?? 0) > 0 }
    }

    const id = crypto.randomUUID()
    const docKey = `${docKeyPrefix}-DOC-${nextDocNum}`
    const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${id.slice(0, 6)}`
    await env.DB.prepare(
      `INSERT INTO documents (id, user_id, project_id, parent_id, doc_key, title, slug, doc_type, content, mcp_visibility)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'mcp_enabled')`
    )
      .bind(
        id,
        token.userId,
        projectId,
        args.parent_id ? String(args.parent_id) : null,
        docKey,
        title,
        slug,
        String(args.doc_type ?? 'page'),
        content
      )
      .run()
    return { id, doc_key: docKey, title, project_key: projectKey ?? 'Personal' }
  }

  if (toolName === 'log_work') {
    const issueKey = String(args.issue_key ?? '').toUpperCase()
    const minutes = Math.max(1, Math.round(Number(args.duration_minutes ?? 15)))
    const issue = await env.DB.prepare(
      `SELECT i.id, i.project_id, p.project_key FROM issues i
       LEFT JOIN projects p ON p.id = i.project_id
       WHERE i.issue_key = ? AND i.user_id = ? AND i.mcp_visibility = 'mcp_enabled'`
    )
      .bind(issueKey, token.userId)
      .first<{ id: string; project_id: string | null; project_key: string | null }>()

    if (!issue || !issue.project_id) {
      throw new Error(`Issue ${issueKey} not found, private, or has no project`)
    }
    if (issue.project_key && !isProjectAllowed(token, issue.project_key)) {
      throw new Error(`Access denied for project ${issue.project_key}`)
    }

    const end = new Date()
    const start = new Date(end.getTime() - minutes * 60_000)
    const id = crypto.randomUUID()
    await env.DB.prepare(
      `INSERT INTO time_entries (id, user_id, project_id, issue_id, description, start_time, end_time, duration)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        token.userId,
        issue.project_id,
        issue.id,
        args.note ? String(args.note) : `MCP worklog on ${issueKey}`,
        start.toISOString(),
        end.toISOString(),
        minutes
      )
      .run()
    return { id, issue_key: issueKey, duration_minutes: minutes }
  }

  throw new Error(`Unknown tool: ${toolName}`)
}
