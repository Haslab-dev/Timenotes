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
    name: 'timenotes_search_knowledge',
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
    name: 'timenotes_list_issues',
    description: 'List MCP-enabled TimeNotes issues filtered by project_key, status, or priority.',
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
    name: 'timenotes_get_issue',
    description: 'Get full details of an MCP-enabled TimeNotes issue by issue_key (e.g. HAS-1), including worklogs.',
    inputSchema: {
      type: 'object',
      properties: { issue_key: { type: 'string' } },
      required: ['issue_key'],
    },
  },
  {
    name: 'timenotes_list_documents',
    description: 'List MCP-enabled TimeNotes documents, notes, books, ADRs, and runbooks.',
    inputSchema: {
      type: 'object',
      properties: {
        project_key: { type: 'string' },
        doc_type: { type: 'string', enum: ['page', 'book', 'adr', 'runbook', 'markdown'] },
      },
    },
  },
  {
    name: 'timenotes_get_document',
    description: 'Read the full Markdown content of an MCP-enabled TimeNotes document or note by ID or doc_key (e.g. HAS-DOC-1).',
    inputSchema: {
      type: 'object',
      properties: { document_id: { type: 'string', description: 'Document UUID or doc_key (e.g. HAS-DOC-1)' } },
      required: ['document_id'],
    },
  },
  {
    name: 'timenotes_list_comments',
    description: 'List comments on an MCP-enabled TimeNotes issue (e.g. HAS-1) or document (e.g. HAS-DOC-1).',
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
    name: 'timenotes_add_comment',
    description: 'Add a comment to an MCP-enabled TimeNotes issue (e.g. HAS-1) or document (e.g. HAS-DOC-1).',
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
    name: 'timenotes_list_schedule',
    description: 'List scheduled MCP-enabled TimeNotes issues/tasks with due_date between from_date and to_date (YYYY-MM-DD).',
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
    name: 'timenotes_create_issue',
    description: 'Create a new issue or scheduled task in an MCP-enabled TimeNotes project.',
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
    name: 'timenotes_update_issue_status',
    description: 'Update the workflow status of an MCP-enabled TimeNotes issue.',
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
    name: 'timenotes_upsert_knowledge_doc',
    description: 'Create or update an MCP-enabled TimeNotes knowledge document, note, book page, ADR, or runbook.',
    inputSchema: {
      type: 'object',
      properties: {
        document_id: { type: 'string', description: 'Optional existing document ID to update' },
        project_key: { type: 'string', description: 'Optional project key; omit or use Personal for Personal doc' },
        title: { type: 'string' },
        content: { type: 'string' },
        doc_type: { type: 'string', enum: ['page', 'book', 'adr', 'runbook', 'markdown'] },
        parent_id: { type: 'string' },
      },
      required: ['title', 'content'],
    },
  },
  {
    name: 'timenotes_list_worklogs',
    description: 'List TimeNotes timesheet / worklog entries with total minutes and hours, filtered by project_key, issue_key, or date range.',
    inputSchema: {
      type: 'object',
      properties: {
        project_key: { type: 'string' },
        issue_key: { type: 'string' },
        from_date: { type: 'string', description: 'YYYY-MM-DD' },
        to_date: { type: 'string', description: 'YYYY-MM-DD' },
      },
    },
  },
  {
    name: 'timenotes_log_work',
    description: 'Log TimeNotes timesheet / worklog minutes onto an MCP-enabled issue_key, project_key, or doc_key.',
    inputSchema: {
      type: 'object',
      properties: {
        issue_key: { type: 'string', description: 'Optional issue key (e.g. HAS-1)' },
        project_key: { type: 'string', description: 'Optional project key (required if issue_key is omitted)' },
        doc_key: { type: 'string', description: 'Optional document key (e.g. HAS-DOC-1)' },
        duration_minutes: { type: 'number' },
        note: { type: 'string' },
        start_time: { type: 'string', description: 'Optional ISO-8601 start timestamp' },
      },
      required: ['duration_minutes'],
    },
  },
  {
    name: 'timenotes_update_worklog',
    description: 'Update an existing TimeNotes timesheet / worklog entry (duration, note, or timestamps).',
    inputSchema: {
      type: 'object',
      properties: {
        worklog_id: { type: 'string' },
        duration_minutes: { type: 'number' },
        note: { type: 'string' },
        start_time: { type: 'string' },
        end_time: { type: 'string' },
      },
      required: ['worklog_id'],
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
                text: `Call timenotes_list_issues(project_key="${args.project_key || ''}") and summarize progress, blockers, and total worklog hours.`,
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
                text: `Call timenotes_get_issue(issue_key="${args.issue_key || ''}") and draft a concise ADR (Context, Decision, Consequences), then save it via timenotes_upsert_knowledge_doc with doc_type="adr".`,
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
    const rawToolName = String(rpc.params?.name ?? '')
    const toolName = rawToolName.startsWith('timenotes_') ? rawToolName : `timenotes_${rawToolName}`
    const args = (rpc.params?.arguments ?? {}) as Record<string, unknown>

    const requiredScope =
      toolName === 'timenotes_log_work' || toolName === 'timenotes_update_worklog'
        ? 'worklog'
        : toolName === 'timenotes_create_issue' ||
            toolName === 'timenotes_update_issue_status' ||
            toolName === 'timenotes_upsert_knowledge_doc' ||
            toolName === 'timenotes_add_comment'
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

async function resolveProjectKey(env: Env, userId: string, raw?: unknown): Promise<string | undefined> {
  if (!raw) return undefined
  const input = String(raw).trim()
  const upper = input.toUpperCase()
  if (!upper || upper === 'PERSONAL' || upper === 'PERS') return undefined
  // Match by exact project_key OR by full project name (case/space tolerant)
  const row = await env.DB.prepare(
    `SELECT project_key FROM projects
     WHERE user_id = ? AND mcp_visibility = 'mcp_enabled'
       AND (UPPER(project_key) = ? OR UPPER(TRIM(name)) = ? OR REPLACE(UPPER(TRIM(name)), ' ', '') = ?)
     LIMIT 1`
  )
    .bind(userId, upper, upper, upper)
    .first<{ project_key: string }>()
  return row?.project_key
}

async function executeMcpTool(
  env: Env,
  token: VerifiedMcpToken,
  toolName: string,
  args: Record<string, unknown>
): Promise<unknown> {
  if (toolName === 'timenotes_search_knowledge') {
    const query = String(args.query ?? '')
    const projectKey = await resolveProjectKey(env, token.userId, args.project_key)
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

  if (toolName === 'timenotes_list_documents') {
    const projectKey = await resolveProjectKey(env, token.userId, args.project_key)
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

  if (toolName === 'timenotes_get_document') {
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

  if (toolName === 'timenotes_list_comments' || toolName === 'timenotes_add_comment') {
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

    if (toolName === 'timenotes_list_comments') {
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

  if (toolName === 'timenotes_list_schedule') {
    const projectKey = await resolveProjectKey(env, token.userId, args.project_key)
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

  if (toolName === 'timenotes_list_issues') {
    const projectKey = await resolveProjectKey(env, token.userId, args.project_key)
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

  if (toolName === 'timenotes_get_issue') {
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

  if (toolName === 'timenotes_create_issue') {
    const projectKey = await resolveProjectKey(env, token.userId, args.project_key)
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

  if (toolName === 'timenotes_update_issue_status') {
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

  if (toolName === 'timenotes_upsert_knowledge_doc') {
    const projectKey = await resolveProjectKey(env, token.userId, args.project_key)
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

  if (toolName === 'timenotes_list_worklogs') {
    const projectKey = await resolveProjectKey(env, token.userId, args.project_key)
    if (projectKey && !isProjectAllowed(token, projectKey)) {
      throw new Error(`Access denied for project ${projectKey}`)
    }

    const clauses = [`te.user_id = ?`, `p.mcp_visibility = 'mcp_enabled'`]
    const params: unknown[] = [token.userId]

    if (projectKey) {
      clauses.push(`p.project_key = ?`)
      params.push(projectKey)
    }
    if (args.issue_key) {
      clauses.push(`i.issue_key = ?`)
      params.push(String(args.issue_key).toUpperCase())
    }
    if (args.from_date) {
      clauses.push(`te.start_time >= ?`)
      params.push(String(args.from_date))
    }
    if (args.to_date) {
      clauses.push(`te.start_time <= ?`)
      params.push(`${String(args.to_date)}T23:59:59.999Z`)
    }

    const rows = await env.DB.prepare(
      `SELECT te.id, te.description, te.duration, te.start_time, te.end_time,
              p.project_key, p.name AS project_name, i.issue_key, d.doc_key
       FROM time_entries te
       JOIN projects p ON p.id = te.project_id
       LEFT JOIN issues i ON i.id = te.issue_id
       LEFT JOIN documents d ON d.id = te.document_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY te.start_time DESC
       LIMIT 100`
    )
      .bind(...params)
      .all<{
        id: string
        description: string | null
        duration: number
        start_time: string
        end_time: string
        project_key: string
        project_name: string
        issue_key: string | null
        doc_key: string | null
      }>()

    const visible = rows.results.filter((r) => isProjectAllowed(token, r.project_key))
    const totalMinutes = visible.reduce((sum, r) => sum + (Number(r.duration) || 0), 0)
    return {
      total_minutes: totalMinutes,
      total_hours: Number((totalMinutes / 60).toFixed(2)),
      worklogs: visible,
    }
  }

  if (toolName === 'timenotes_log_work') {
    const minutes = Math.max(1, Math.round(Number(args.duration_minutes ?? 15)))
    const issueKey = args.issue_key ? String(args.issue_key).toUpperCase() : undefined
    const explicitProjectKey = await resolveProjectKey(env, token.userId, args.project_key)
    const docKey = args.doc_key ? String(args.doc_key).toUpperCase() : undefined

    let projectId: string | null = null
    let projectKey: string | null = null
    let issueId: string | null = null
    let documentId: string | null = null

    if (issueKey) {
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
      issueId = issue.id
      projectId = issue.project_id
      projectKey = issue.project_key
    } else if (explicitProjectKey) {
      const proj = await env.DB.prepare(
        `SELECT id, project_key FROM projects
         WHERE user_id = ? AND project_key = ? AND mcp_visibility = 'mcp_enabled'`
      )
        .bind(token.userId, explicitProjectKey)
        .first<{ id: string; project_key: string }>()
      if (!proj) {
        throw new Error(`MCP-enabled project ${explicitProjectKey} not found`)
      }
      projectId = proj.id
      projectKey = proj.project_key
    } else {
      throw new Error('Provide either issue_key or project_key')
    }

    if (projectKey && !isProjectAllowed(token, projectKey)) {
      throw new Error(`Access denied for project ${projectKey}`)
    }

    if (docKey) {
      const doc = await env.DB.prepare(
        `SELECT id FROM documents WHERE (id = ? OR doc_key = ?) AND user_id = ? AND mcp_visibility = 'mcp_enabled'`
      )
        .bind(docKey, docKey, token.userId)
        .first<{ id: string }>()
      if (doc) documentId = doc.id
    }

    const start = args.start_time ? new Date(String(args.start_time)) : new Date(Date.now() - minutes * 60_000)
    const end = new Date(start.getTime() + minutes * 60_000)
    const id = crypto.randomUUID()
    await env.DB.prepare(
      `INSERT INTO time_entries (id, user_id, project_id, issue_id, document_id, description, start_time, end_time, duration)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        token.userId,
        projectId,
        issueId,
        documentId,
        args.note ? String(args.note) : `MCP worklog (${issueKey || projectKey})`,
        start.toISOString(),
        end.toISOString(),
        minutes
      )
      .run()
    return { id, project_key: projectKey, issue_key: issueKey ?? null, duration_minutes: minutes }
  }

  if (toolName === 'timenotes_update_worklog') {
    const worklogId = String(args.worklog_id ?? '')
    const existing = await env.DB.prepare(
      `SELECT te.id, te.duration, te.description, te.start_time, te.end_time, p.project_key, p.mcp_visibility
       FROM time_entries te
       JOIN projects p ON p.id = te.project_id
       WHERE te.id = ? AND te.user_id = ?`
    )
      .bind(worklogId, token.userId)
      .first<{
        id: string
        duration: number
        description: string | null
        start_time: string
        end_time: string
        project_key: string
        mcp_visibility: string
      }>()

    if (!existing || existing.mcp_visibility !== 'mcp_enabled' || !isProjectAllowed(token, existing.project_key)) {
      throw new Error(`Worklog ${worklogId} not found or not MCP-enabled`)
    }

    const nextDuration =
      args.duration_minutes !== undefined
        ? Math.max(1, Math.round(Number(args.duration_minutes)))
        : existing.duration
    const nextNote = args.note !== undefined ? String(args.note) : existing.description
    const nextStart = args.start_time ? String(args.start_time) : existing.start_time
    const nextEnd = args.end_time ? String(args.end_time) : existing.end_time

    await env.DB.prepare(
      `UPDATE time_entries
       SET duration = ?, description = ?, start_time = ?, end_time = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ? AND user_id = ?`
    )
      .bind(nextDuration, nextNote, nextStart, nextEnd, worklogId, token.userId)
      .run()

    return { id: worklogId, duration_minutes: nextDuration, note: nextNote }
  }

  throw new Error(`Unknown tool: ${toolName}`)
}
