import { d1Api } from '@/lib/api/d1-client'
import type {
  DocumentTreeNode,
  DocumentType,
  HybridSearchResult,
  Issue,
  IssueLink,
  IssueLinkType,
  IssuePriority,
  IssueStatus,
  IssueType,
  McpAuditLog,
  McpToken,
  McpTokenScope,
  McpVisibility,
  PasswordEntry,
  SpaceProject,
  WorklogEntry,
  WorkspaceComment,
  WorkspaceDocument,
} from '@/lib/types'

interface RawProjectRow {
  id: string
  user_id: string
  project_key: string
  name: string
  description: string | null
  color: string
  issue_counter: number
  doc_counter?: number
  sort_order?: number
  mcp_visibility: McpVisibility
  created_at: string
  updated_at: string
}

interface RawDocumentRow {
  id: string
  user_id: string
  project_id: string | null
  parent_id: string | null
  doc_key: string | null
  title: string
  slug: string
  doc_type: DocumentType
  content: string
  blocks_json: string | null
  icon: string | null
  cover_url: string | null
  sort_order: number
  mcp_visibility: McpVisibility
  is_archived: number
  legacy_source: string | null
  legacy_id: string | null
  created_at: string
  updated_at: string
}

interface RawIssueRow {
  id: string
  user_id: string
  project_id: string | null
  issue_key: string
  issue_type: IssueType
  title: string
  description: string
  status: IssueStatus
  priority: IssuePriority
  labels_json: string
  due_date: string | null
  due_time: string | null
  parent_issue_id: string | null
  reminder_minutes: number | null
  notified: number
  mcp_visibility: McpVisibility
  completed_at: string | null
  created_at: string
  updated_at: string
  total_logged_minutes?: number
}

interface RawWorklogRow {
  id: string
  user_id: string
  project_id: string
  issue_id: string | null
  document_id: string | null
  description: string | null
  start_time: string
  end_time: string
  duration: number
  created_at: string
  updated_at: string
}

interface RawMcpTokenRow {
  id: string
  user_id: string
  name: string
  token_prefix: string
  scopes_json: string
  project_keys_json: string
  last_used_at: string | null
  expires_at: string | null
  revoked_at: string | null
  created_at: string
}

interface RawAuditLogRow {
  id: string
  user_id: string
  token_id: string | null
  tool_name: string
  resource_uri: string | null
  arguments_summary: string | null
  status: 'ok' | 'denied' | 'error'
  created_at: string
}

function mapProject(row: RawProjectRow): SpaceProject {
  return {
    id: row.id,
    userId: row.user_id,
    projectKey: row.project_key,
    name: row.name,
    description: row.description ?? undefined,
    color: row.color,
    issueCounter: row.issue_counter,
    docCounter: row.doc_counter ?? 0,
    sortOrder: row.sort_order ?? 0,
    mcpVisibility: row.mcp_visibility,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}

function mapDocument(row: RawDocumentRow): WorkspaceDocument {
  return {
    id: row.id,
    userId: row.user_id,
    projectId: row.project_id ?? undefined,
    parentId: row.parent_id ?? undefined,
    docKey: row.doc_key ?? undefined,
    title: row.title,
    slug: row.slug,
    docType: row.doc_type,
    content: row.content,
    blocksJson: row.blocks_json ?? undefined,
    icon: row.icon ?? undefined,
    coverUrl: row.cover_url ?? undefined,
    sortOrder: row.sort_order,
    mcpVisibility: row.mcp_visibility,
    isArchived: Boolean(row.is_archived),
    tags: [],
    legacySource: row.legacy_source ?? undefined,
    legacyId: row.legacy_id ?? undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}

function safeJsonArray(raw: string | undefined): string[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

function mapIssue(row: RawIssueRow): Issue {
  return {
    id: row.id,
    userId: row.user_id,
    projectId: row.project_id ?? undefined,
    issueKey: row.issue_key,
    issueType: row.issue_type,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    labels: safeJsonArray(row.labels_json),
    dueDate: row.due_date ?? undefined,
    dueTime: row.due_time ?? undefined,
    parentIssueId: row.parent_issue_id ?? undefined,
    reminderMinutes: row.reminder_minutes ?? undefined,
    notified: Boolean(row.notified),
    mcpVisibility: row.mcp_visibility,
    completedAt: row.completed_at ? new Date(row.completed_at) : undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
    totalLoggedMinutes: row.total_logged_minutes ?? 0,
  }
}

function mapWorklog(row: RawWorklogRow): WorklogEntry {
  return {
    id: row.id,
    userId: row.user_id,
    projectId: row.project_id,
    issueId: row.issue_id ?? undefined,
    documentId: row.document_id ?? undefined,
    description: row.description ?? undefined,
    startTime: new Date(row.start_time),
    endTime: new Date(row.end_time),
    duration: row.duration,
    tags: [],
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}

export function buildDocumentTree(docs: WorkspaceDocument[]): DocumentTreeNode[] {
  const byId = new Map<string, DocumentTreeNode>()
  const roots: DocumentTreeNode[] = []

  for (const doc of docs) {
    byId.set(doc.id, { ...doc, children: [] })
  }

  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) {
      byId.get(node.parentId)!.children.push(node)
    } else {
      roots.push(node)
    }
  }

  return roots
}

export const workspaceApi = {
  // Projects / Spaces
  async listProjects(): Promise<SpaceProject[]> {
    const res = await d1Api.get<{ projects: RawProjectRow[] }>('/projects')
    return res.projects.map(mapProject)
  },

  async createProject(input: {
    name: string
    projectKey: string
    description?: string
    color?: string
    mcpVisibility?: McpVisibility
  }): Promise<SpaceProject> {
    const res = await d1Api.post<{ project: RawProjectRow }>('/projects', input)
    return mapProject(res.project)
  },

  async updateProject(
    id: string,
    input: {
      name?: string
      projectKey?: string
      description?: string
      color?: string
      sortOrder?: number
      mcpVisibility?: McpVisibility
    }
  ): Promise<SpaceProject> {
    const res = await d1Api.patch<{ project: RawProjectRow }>(`/projects/${id}`, input)
    return mapProject(res.project)
  },

  async deleteProject(id: string): Promise<void> {
    await d1Api.delete(`/projects/${id}`)
  },

  async reorderProjects(orderedIds: string[]): Promise<void> {
    await d1Api.post('/projects/reorder', { orderedIds })
  },

  // Documents
  async listDocuments(params?: {
    projectId?: string
    docType?: DocumentType
  }): Promise<WorkspaceDocument[]> {
    const search = new URLSearchParams()
    if (params?.projectId) search.set('projectId', params.projectId)
    if (params?.docType) search.set('docType', params.docType)
    const qs = search.toString()
    const res = await d1Api.get<{ documents: RawDocumentRow[] }>(`/documents${qs ? `?${qs}` : ''}`)
    return res.documents.map(mapDocument)
  },

  async getDocument(id: string): Promise<WorkspaceDocument> {
    const res = await d1Api.get<{ document: RawDocumentRow }>(`/documents/${id}`)
    return mapDocument(res.document)
  },

  async createDocument(input: {
    title: string
    projectId?: string | null
    parentId?: string | null
    docType?: DocumentType
    content?: string
    blocksJson?: string | null
    sortOrder?: number
    mcpVisibility?: McpVisibility
  }): Promise<WorkspaceDocument> {
    const res = await d1Api.post<{ document: RawDocumentRow }>('/documents', input)
    return mapDocument(res.document)
  },

  async updateDocument(
    id: string,
    input: Partial<{
      title: string
      projectId: string | null
      parentId: string | null
      docType: DocumentType
      content: string
      blocksJson: string | null
      mcpVisibility: McpVisibility
      isArchived: boolean
    }>
  ): Promise<WorkspaceDocument> {
    const res = await d1Api.patch<{ document: RawDocumentRow }>(`/documents/${id}`, input)
    return mapDocument(res.document)
  },

  async deleteDocument(id: string): Promise<void> {
    await d1Api.delete(`/documents/${id}`)
  },

  // Issues
  async listIssues(params?: {
    projectId?: string
    status?: IssueStatus
    priority?: IssuePriority
  }): Promise<Issue[]> {
    const search = new URLSearchParams()
    if (params?.projectId) search.set('projectId', params.projectId)
    if (params?.status) search.set('status', params.status)
    if (params?.priority) search.set('priority', params.priority)
    const qs = search.toString()
    const res = await d1Api.get<{ issues: RawIssueRow[] }>(`/issues${qs ? `?${qs}` : ''}`)
    return res.issues.map(mapIssue)
  },

  async getIssueDetail(idOrKey: string): Promise<{
    issue: Issue
    links: IssueLink[]
    worklogs: WorklogEntry[]
  }> {
    const res = await d1Api.get<{
      issue: RawIssueRow
      links: Array<{
        id: string
        user_id: string
        source_issue_id: string
        target_issue_id: string | null
        target_document_id: string | null
        link_type: IssueLinkType
        created_at: string
      }>
      worklogs: RawWorklogRow[]
    }>(`/issues/${encodeURIComponent(idOrKey)}`)

    return {
      issue: mapIssue(res.issue),
      links: res.links.map((l) => ({
        id: l.id,
        userId: l.user_id,
        sourceIssueId: l.source_issue_id,
        targetIssueId: l.target_issue_id ?? undefined,
        targetDocumentId: l.target_document_id ?? undefined,
        linkType: l.link_type,
        createdAt: new Date(l.created_at),
      })),
      worklogs: res.worklogs.map(mapWorklog),
    }
  },

  async createIssue(input: {
    title: string
    description?: string
    projectId?: string | null
    issueType?: IssueType
    status?: IssueStatus
    priority?: IssuePriority
    labels?: string[]
    dueDate?: string | null
    mcpVisibility?: McpVisibility
  }): Promise<Issue> {
    const res = await d1Api.post<{ issue: RawIssueRow }>('/issues', input)
    return mapIssue(res.issue)
  },

  async updateIssue(
    idOrKey: string,
    input: Partial<{
      title: string
      description: string
      issueType: IssueType
      status: IssueStatus
      priority: IssuePriority
      labels: string[]
      dueDate: string | null
      mcpVisibility: McpVisibility
    }>
  ): Promise<Issue> {
    const res = await d1Api.patch<{ issue: RawIssueRow }>(
      `/issues/${encodeURIComponent(idOrKey)}`,
      input
    )
    return mapIssue(res.issue)
  },

  async createIssueLink(input: {
    sourceIssueId: string
    targetIssueId?: string
    targetDocumentId?: string
    linkType: IssueLinkType
  }): Promise<void> {
    await d1Api.post('/issue-links', input)
  },

  // Worklogs
  async listWorklogs(params?: { issueId?: string; projectId?: string }): Promise<WorklogEntry[]> {
    const search = new URLSearchParams()
    if (params?.issueId) search.set('issueId', params.issueId)
    if (params?.projectId) search.set('projectId', params.projectId)
    const qs = search.toString()
    const res = await d1Api.get<{ worklogs: RawWorklogRow[] }>(`/worklogs${qs ? `?${qs}` : ''}`)
    return res.worklogs.map(mapWorklog)
  },

  async logWork(input: {
    projectId: string
    issueId?: string | null
    documentId?: string | null
    description?: string
    startTime: string
    endTime: string
    duration: number
  }): Promise<WorklogEntry> {
    const res = await d1Api.post<{ worklog: RawWorklogRow }>('/worklogs', input)
    return mapWorklog(res.worklog)
  },

  // Hybrid Search
  async search(query: string): Promise<HybridSearchResult[]> {
    const res = await d1Api.get<{ results: HybridSearchResult[] }>(
      `/search?q=${encodeURIComponent(query)}`
    )
    return res.results
  },

  // MCP Tokens & Audit Logs
  async listMcpTokens(): Promise<McpToken[]> {
    const res = await d1Api.get<{ tokens: RawMcpTokenRow[] }>('/mcp-tokens')
    return res.tokens.map((t) => ({
      id: t.id,
      userId: t.user_id,
      name: t.name,
      tokenPrefix: t.token_prefix,
      scopes: safeJsonArray(t.scopes_json) as McpTokenScope[],
      projectKeys: safeJsonArray(t.project_keys_json),
      lastUsedAt: t.last_used_at ? new Date(t.last_used_at) : undefined,
      expiresAt: t.expires_at ? new Date(t.expires_at) : undefined,
      revokedAt: t.revoked_at ? new Date(t.revoked_at) : undefined,
      createdAt: new Date(t.created_at),
    }))
  },

  async createMcpToken(input: {
    name: string
    scopes: McpTokenScope[]
    projectKeys: string[]
  }): Promise<{ id: string; rawToken: string; prefix: string }> {
    return d1Api.post('/mcp-tokens', input)
  },

  async revokeMcpToken(id: string): Promise<void> {
    await d1Api.delete(`/mcp-tokens/${id}`)
  },

  async listMcpAuditLogs(): Promise<McpAuditLog[]> {
    const res = await d1Api.get<{ logs: RawAuditLogRow[] }>('/mcp-audit-logs')
    return res.logs.map((l) => ({
      id: l.id,
      userId: l.user_id,
      tokenId: l.token_id ?? undefined,
      toolName: l.tool_name,
      resourceUri: l.resource_uri ?? undefined,
      argumentsSummary: l.arguments_summary ?? undefined,
      status: l.status,
      createdAt: new Date(l.created_at),
    }))
  },

  // Comments
  async listComments(
    entityType: 'issue' | 'document',
    entityId: string
  ): Promise<WorkspaceComment[]> {
    const res = await d1Api.get<{
      comments: Array<{
        id: string
        user_id: string
        entity_type: 'issue' | 'document'
        entity_id: string
        author_name: string
        author_type: 'user' | 'mcp_agent'
        body: string
        created_at: string
        updated_at: string
      }>
    }>(`/comments?entityType=${entityType}&entityId=${encodeURIComponent(entityId)}`)

    return res.comments.map((c) => ({
      id: c.id,
      userId: c.user_id,
      entityType: c.entity_type,
      entityId: c.entity_id,
      authorName: c.author_name,
      authorType: c.author_type,
      body: c.body,
      createdAt: new Date(c.created_at),
      updatedAt: new Date(c.updated_at),
    }))
  },

  async addComment(input: {
    entityType: 'issue' | 'document'
    entityId: string
    body: string
  }): Promise<WorkspaceComment> {
    const res = await d1Api.post<{
      comment: {
        id: string
        user_id: string
        entity_type: 'issue' | 'document'
        entity_id: string
        author_name: string
        author_type: 'user' | 'mcp_agent'
        body: string
        created_at: string
        updated_at: string
      }
    }>('/comments', input)

    return {
      id: res.comment.id,
      userId: res.comment.user_id,
      entityType: res.comment.entity_type,
      entityId: res.comment.entity_id,
      authorName: res.comment.author_name,
      authorType: res.comment.author_type,
      body: res.comment.body,
      createdAt: new Date(res.comment.created_at),
      updatedAt: new Date(res.comment.updated_at),
    }
  },

  async deleteComment(id: string): Promise<void> {
    await d1Api.delete(`/comments/${id}`)
  },

  // Private Password Manager
  async listPasswords(): Promise<PasswordEntry[]> {
    const res = await d1Api.get<{
      passwords: Array<{
        id: string
        userId: string
        name: string
        url?: string
        username?: string
        password: string
        notes?: string
        createdAt: string
        updatedAt: string
      }>
    }>('/passwords')
    return res.passwords.map((p) => ({
      ...p,
      createdAt: new Date(p.createdAt),
      updatedAt: new Date(p.updatedAt),
    }))
  },

  async createPassword(input: {
    name: string
    url?: string
    username?: string
    password: string
    notes?: string
  }): Promise<PasswordEntry> {
    const res = await d1Api.post<{
      password: {
        id: string
        userId: string
        name: string
        url?: string
        username?: string
        password: string
        notes?: string
        createdAt: string
        updatedAt: string
      }
    }>('/passwords', input)
    return {
      ...res.password,
      createdAt: new Date(res.password.createdAt),
      updatedAt: new Date(res.password.updatedAt),
    }
  },

  async updatePassword(
    id: string,
    input: {
      name?: string
      url?: string
      username?: string
      password?: string
      notes?: string
    }
  ): Promise<PasswordEntry> {
    const res = await d1Api.patch<{
      password: {
        id: string
        userId: string
        name: string
        url?: string
        username?: string
        password: string
        notes?: string
        createdAt: string
        updatedAt: string
      }
    }>(`/passwords/${id}`, input)
    return {
      ...res.password,
      createdAt: new Date(res.password.createdAt),
      updatedAt: new Date(res.password.updatedAt),
    }
  },

  async deletePassword(id: string): Promise<void> {
    await d1Api.delete(`/passwords/${id}`)
  },
}
