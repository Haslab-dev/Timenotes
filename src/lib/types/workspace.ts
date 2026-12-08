// Unified Workspace Domain Types (Notion-like Docs + Jira-style Issues + Native Worklogs + MCP)

export type McpVisibility = 'private' | 'mcp_enabled'

export type DocumentType = 'page' | 'book' | 'adr' | 'runbook' | 'markdown'

export type IssueType = 'epic' | 'story' | 'task' | 'bug'

export type IssueStatus = 'backlog' | 'in_progress' | 'review' | 'done' | 'cancelled'

export type IssuePriority = 'low' | 'medium' | 'high' | 'urgent'

export type IssueLinkType = 'blocks' | 'blocked_by' | 'relates_to' | 'duplicates' | 'documents'

export type McpTokenScope = 'read' | 'write' | 'worklog'

export interface SpaceProject {
  id: string
  userId: string
  projectKey: string
  name: string
  description?: string
  color: string
  issueCounter: number
  docCounter: number
  sortOrder?: number
  mcpVisibility: McpVisibility
  createdAt: Date
  updatedAt: Date
}

export interface WorkspaceDocument {
  id: string
  userId: string
  projectId?: string
  parentId?: string
  docKey?: string
  title: string
  slug: string
  docType: DocumentType
  content: string
  blocksJson?: string
  icon?: string
  coverUrl?: string
  sortOrder: number
  mcpVisibility: McpVisibility
  isArchived: boolean
  tags: string[]
  legacySource?: string
  legacyId?: string
  createdAt: Date
  updatedAt: Date
}

export interface DocumentTreeNode extends WorkspaceDocument {
  children: DocumentTreeNode[]
}

export interface Issue {
  id: string
  userId: string
  projectId?: string
  issueKey: string
  issueType: IssueType
  title: string
  description: string
  status: IssueStatus
  priority: IssuePriority
  labels: string[]
  dueDate?: string
  dueTime?: string
  parentIssueId?: string
  reminderMinutes?: number
  notified: boolean
  mcpVisibility: McpVisibility
  completedAt?: Date
  createdAt: Date
  updatedAt: Date
  // Hydrated aggregates (optional)
  totalLoggedMinutes?: number
}

export interface IssueLink {
  id: string
  userId: string
  sourceIssueId: string
  targetIssueId?: string
  targetDocumentId?: string
  linkType: IssueLinkType
  createdAt: Date
}

export interface WorklogEntry {
  id: string
  userId: string
  projectId: string
  issueId?: string
  documentId?: string
  description?: string
  startTime: Date
  endTime: Date
  duration: number // minutes
  tags: string[]
  createdAt: Date
  updatedAt: Date
}

export interface McpToken {
  id: string
  userId: string
  name: string
  tokenPrefix: string
  scopes: McpTokenScope[]
  projectKeys: string[]
  lastUsedAt?: Date
  expiresAt?: Date
  revokedAt?: Date
  createdAt: Date
}

export interface McpAuditLog {
  id: string
  userId: string
  tokenId?: string
  toolName: string
  resourceUri?: string
  argumentsSummary?: string
  status: 'ok' | 'denied' | 'error'
  createdAt: Date
}

export interface WorkspaceComment {
  id: string
  userId: string
  entityType: 'issue' | 'document'
  entityId: string
  authorName: string
  authorType: 'user' | 'mcp_agent'
  body: string
  createdAt: Date
  updatedAt: Date
}

export interface PasswordEntry {
  id: string
  userId: string
  name: string
  url?: string
  username?: string
  password: string
  notes?: string
  createdAt: Date
  updatedAt: Date
}

export interface HybridSearchResult {
  entityType: 'document' | 'issue'
  id: string
  title: string
  snippet: string
  issueKey?: string
  docType?: DocumentType
  projectId?: string
  score: number
  source: 'fts5' | 'vector' | 'hybrid'
}

export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = {
  backlog: 'Backlog',
  in_progress: 'In Progress',
  review: 'Review',
  done: 'Done',
  cancelled: 'Cancelled',
}

export const ISSUE_TYPE_LABELS: Record<IssueType, string> = {
  epic: 'Epic',
  story: 'Story',
  task: 'Task',
  bug: 'Bug',
}

export const DOC_TYPE_LABELS: Record<DocumentType, string> = {
  page: 'Page',
  book: 'Book',
  adr: 'ADR',
  runbook: 'Runbook',
  markdown: 'Markdown',
}
