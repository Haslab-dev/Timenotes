import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { buildDocumentTree, workspaceApi } from '../api/workspace-api'
import type {
  DocumentType,
  IssueLinkType,
  IssuePriority,
  IssueStatus,
  IssueType,
  McpTokenScope,
  McpVisibility,
} from '@/lib/types'

export const workspaceKeys = {
  projects: ['workspace', 'projects'] as const,
  documents: (params?: { projectId?: string; docType?: DocumentType }) =>
    ['workspace', 'documents', params ?? {}] as const,
  document: (id: string) => ['workspace', 'document', id] as const,
  issues: (params?: { projectId?: string; status?: IssueStatus; priority?: IssuePriority }) =>
    ['workspace', 'issues', params ?? {}] as const,
  issueDetail: (idOrKey: string) => ['workspace', 'issue', idOrKey] as const,
  worklogs: (params?: { issueId?: string; projectId?: string }) =>
    ['workspace', 'worklogs', params ?? {}] as const,
  search: (q: string) => ['workspace', 'search', q] as const,
  mcpTokens: ['workspace', 'mcp-tokens'] as const,
  mcpAuditLogs: ['workspace', 'mcp-audit-logs'] as const,
  comments: (entityType: 'issue' | 'document', entityId: string) =>
    ['workspace', 'comments', entityType, entityId] as const,
  passwords: ['workspace', 'passwords'] as const,
}

export function useSpaceProjects() {
  return useQuery({
    queryKey: workspaceKeys.projects,
    queryFn: () => workspaceApi.listProjects(),
  })
}

export function useCreateSpaceProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: workspaceApi.createProject,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: workspaceKeys.projects })
      qc.invalidateQueries({ queryKey: ['workspace', 'documents'] })
      qc.invalidateQueries({ queryKey: ['workspace', 'issues'] })
    },
  })
}

export function useUpdateSpaceProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      ...input
    }: {
      id: string
      name?: string
      projectKey?: string
      description?: string
      color?: string
      sortOrder?: number
      mcpVisibility?: McpVisibility
    }) => workspaceApi.updateProject(id, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: workspaceKeys.projects })
      qc.invalidateQueries({ queryKey: ['workspace', 'documents'] })
      qc.invalidateQueries({ queryKey: ['workspace', 'issues'] })
    },
  })
}

export function useDeleteSpaceProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: workspaceApi.deleteProject,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: workspaceKeys.projects })
      qc.invalidateQueries({ queryKey: ['workspace', 'documents'] })
      qc.invalidateQueries({ queryKey: ['workspace', 'issues'] })
    },
  })
}

export function useReorderSpaceProjects() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: workspaceApi.reorderProjects,
    onSuccess: () => qc.invalidateQueries({ queryKey: workspaceKeys.projects }),
  })
}

export function useDocuments(params?: { projectId?: string; docType?: DocumentType }) {
  return useQuery({
    queryKey: workspaceKeys.documents(params),
    queryFn: () => workspaceApi.listDocuments(params),
  })
}

export function useDocumentTree(projectId?: string) {
  const query = useDocuments(projectId ? { projectId } : undefined)
  const tree = useMemo(() => buildDocumentTree(query.data ?? []), [query.data])
  return { ...query, tree }
}

export function useDocument(id: string | undefined) {
  return useQuery({
    queryKey: workspaceKeys.document(id ?? ''),
    queryFn: () => workspaceApi.getDocument(id!),
    enabled: Boolean(id),
  })
}

export function useCreateDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: workspaceApi.createDocument,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workspace', 'documents'] }),
  })
}

export function useUpdateDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      ...input
    }: {
      id: string
      title?: string
      projectId?: string | null
      parentId?: string | null
      docType?: DocumentType
      content?: string
      blocksJson?: string | null
      mcpVisibility?: McpVisibility
      isArchived?: boolean
    }) => workspaceApi.updateDocument(id, input),
    onSuccess: (_doc, vars) => {
      qc.invalidateQueries({ queryKey: ['workspace', 'documents'] })
      qc.invalidateQueries({ queryKey: workspaceKeys.document(vars.id) })
    },
  })
}

export function useDeleteDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: workspaceApi.deleteDocument,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workspace', 'documents'] }),
  })
}

export function useIssues(params?: {
  projectId?: string
  status?: IssueStatus
  priority?: IssuePriority
}) {
  return useQuery({
    queryKey: workspaceKeys.issues(params),
    queryFn: () => workspaceApi.listIssues(params),
  })
}

export function useIssueDetail(idOrKey: string | undefined) {
  return useQuery({
    queryKey: workspaceKeys.issueDetail(idOrKey ?? ''),
    queryFn: () => workspaceApi.getIssueDetail(idOrKey!),
    enabled: Boolean(idOrKey),
  })
}

export function useCreateIssue() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: workspaceApi.createIssue,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workspace', 'issues'] }),
  })
}

export function useUpdateIssue() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      idOrKey,
      ...input
    }: {
      idOrKey: string
      title?: string
      description?: string
      issueType?: IssueType
      status?: IssueStatus
      priority?: IssuePriority
      labels?: string[]
      dueDate?: string | null
      mcpVisibility?: McpVisibility
    }) => workspaceApi.updateIssue(idOrKey, input),
    onSuccess: (_issue, vars) => {
      qc.invalidateQueries({ queryKey: ['workspace', 'issues'] })
      qc.invalidateQueries({ queryKey: workspaceKeys.issueDetail(vars.idOrKey) })
    },
  })
}

export function useCreateIssueLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      sourceIssueId: string
      targetIssueId?: string
      targetDocumentId?: string
      linkType: IssueLinkType
    }) => workspaceApi.createIssueLink(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workspace', 'issue'] }),
  })
}

export function useWorklogs(params?: { issueId?: string; projectId?: string }) {
  return useQuery({
    queryKey: workspaceKeys.worklogs(params),
    queryFn: () => workspaceApi.listWorklogs(params),
  })
}

export function useLogWork() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: workspaceApi.logWork,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workspace', 'worklogs'] })
      qc.invalidateQueries({ queryKey: ['workspace', 'issues'] })
      qc.invalidateQueries({ queryKey: ['workspace', 'issue'] })
    },
  })
}

export function useHybridSearch(query: string) {
  return useQuery({
    queryKey: workspaceKeys.search(query),
    queryFn: () => workspaceApi.search(query),
    enabled: query.trim().length >= 2,
  })
}

export function useMcpTokens() {
  return useQuery({
    queryKey: workspaceKeys.mcpTokens,
    queryFn: () => workspaceApi.listMcpTokens(),
  })
}

export function useCreateMcpToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { name: string; scopes: McpTokenScope[]; projectKeys: string[] }) =>
      workspaceApi.createMcpToken(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: workspaceKeys.mcpTokens }),
  })
}

export function useRevokeMcpToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: workspaceApi.revokeMcpToken,
    onSuccess: () => qc.invalidateQueries({ queryKey: workspaceKeys.mcpTokens }),
  })
}

export function useMcpAuditLogs() {
  return useQuery({
    queryKey: workspaceKeys.mcpAuditLogs,
    queryFn: () => workspaceApi.listMcpAuditLogs(),
  })
}

export function useComments(entityType: 'issue' | 'document', entityId: string | undefined) {
  return useQuery({
    queryKey: workspaceKeys.comments(entityType, entityId ?? ''),
    queryFn: () => workspaceApi.listComments(entityType, entityId!),
    enabled: Boolean(entityId),
  })
}

export function useAddComment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: workspaceApi.addComment,
    onSuccess: (_c, vars) =>
      qc.invalidateQueries({ queryKey: workspaceKeys.comments(vars.entityType, vars.entityId) }),
  })
}

export function useDeleteComment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id }: { id: string; entityType: 'issue' | 'document'; entityId: string }) =>
      workspaceApi.deleteComment(id),
    onSuccess: (_res, vars) =>
      qc.invalidateQueries({ queryKey: workspaceKeys.comments(vars.entityType, vars.entityId) }),
  })
}

export function usePasswords() {
  return useQuery({
    queryKey: workspaceKeys.passwords,
    queryFn: () => workspaceApi.listPasswords(),
  })
}

export function useCreatePassword() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: workspaceApi.createPassword,
    onSuccess: () => qc.invalidateQueries({ queryKey: workspaceKeys.passwords }),
  })
}

export function useUpdatePassword() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      ...input
    }: {
      id: string
      name?: string
      url?: string
      username?: string
      password?: string
      notes?: string
    }) => workspaceApi.updatePassword(id, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: workspaceKeys.passwords }),
  })
}

export function useDeletePassword() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: workspaceApi.deletePassword,
    onSuccess: () => qc.invalidateQueries({ queryKey: workspaceKeys.passwords }),
  })
}
