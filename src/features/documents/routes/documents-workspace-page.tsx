import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import {
  IconCheck,
  IconChevronRight,
  IconFileText,
  IconLayoutSidebarRight,
  IconLock,
  IconPlus,
  IconTrash,
  IconWorld,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  useCreateDocument,
  useCreateIssue,
  useDeleteDocument,
  useDocument,
  useDocuments,
  useIssues,
  useSpaceProjects,
  useUpdateDocument,
} from '@/features/workspace/hooks/use-workspace'
import { NotionDocEditor } from '../components/notion-doc-editor'
import { CommentsSection } from '@/features/workspace/components/comments-section'
import { DOC_TYPE_LABELS, type DocumentType, type McpVisibility } from '@/lib/types'

export function DocumentsWorkspacePage() {
  const { id: activeDocId } = useParams<{ id?: string }>()
  const navigate = useNavigate()

  const { data: projects = [] } = useSpaceProjects()
  const { data: allDocs = [] } = useDocuments()
  const { data: allIssues = [] } = useIssues()
  const { data: activeDoc, isLoading: docLoading } = useDocument(activeDocId)

  const createDoc = useCreateDocument()
  const updateDoc = useUpdateDocument()
  const deleteDoc = useDeleteDocument()
  const createIssue = useCreateIssue()

  const [showInspector, setShowInspector] = useState(false)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [blocksJson, setBlocksJson] = useState<string | undefined>(undefined)
  const [docType, setDocType] = useState<DocumentType>('page')
  const [projectId, setProjectId] = useState<string>('')
  const [mcpVisibility, setMcpVisibility] = useState<McpVisibility>('private')
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')

  useEffect(() => {
    if (activeDoc) {
      setTitle(activeDoc.title)
      setContent(activeDoc.content)
      setBlocksJson(activeDoc.blocksJson)
      setDocType(activeDoc.docType)
      setProjectId(activeDoc.projectId ?? '')
      setMcpVisibility(activeDoc.mcpVisibility)
      setSaveState('idle')
    }
  }, [activeDoc])

  // Auto-navigate to the first document if user lands on /docs without an :id
  useEffect(() => {
    if (!activeDocId && allDocs.length > 0) {
      navigate(`/docs/${allDocs[0].id}`, { replace: true })
    }
  }, [activeDocId, allDocs, navigate])

  const activeProject = useMemo(
    () => projects.find((p) => p.id === (projectId || activeDoc?.projectId)),
    [projects, projectId, activeDoc?.projectId]
  )

  const breadcrumbs = useMemo(() => {
    if (!activeDoc) return []
    const chain: Array<{ id: string; title: string }> = []
    const byId = new Map(allDocs.map((d) => [d.id, d]))
    let curr = activeDoc.parentId ? byId.get(activeDoc.parentId) : undefined
    while (curr) {
      chain.unshift({ id: curr.id, title: curr.title })
      curr = curr.parentId ? byId.get(curr.parentId) : undefined
    }
    return chain
  }, [activeDoc, allDocs])

  const backlinks = useMemo(() => {
    if (!activeDoc) return []
    const lowerTitle = activeDoc.title.toLowerCase()
    return allDocs.filter(
      (d) =>
        d.id !== activeDoc.id &&
        (d.content.toLowerCase().includes(lowerTitle) || d.content.includes(activeDoc.id))
    )
  }, [activeDoc, allDocs])

  const mentionedIssues = useMemo(() => {
    if (!activeDoc) return []
    return allIssues.filter(
      (i) =>
        content.includes(i.issueKey) ||
        i.description.includes(activeDoc.id) ||
        (activeDoc.projectId && i.projectId === activeDoc.projectId)
    )
  }, [activeDoc, allIssues, content])

  const handleEditorChange = useCallback((payload: { blocksJson: string; markdown: string }) => {
    setBlocksJson(payload.blocksJson)
    setContent(payload.markdown)
    setSaveState('idle')
  }, [])

  const handleSave = async () => {
    if (!activeDoc) return
    setSaveState('saving')
    await updateDoc.mutateAsync({
      id: activeDoc.id,
      title: title.trim() || 'Untitled',
      content,
      blocksJson: blocksJson ?? null,
      docType,
      projectId: projectId || null,
      mcpVisibility,
    })
    setSaveState('saved')
  }

  const handleCreatePage = async (parentId?: string) => {
    const created = await createDoc.mutateAsync({
      title: parentId ? 'Untitled Sub-page' : 'Untitled Page',
      projectId: projectId || null,
      parentId: parentId ?? null,
      docType: 'page',
      content: '',
    })
    navigate(`/docs/${created.id}`)
  }

  const handleCreateIssueFromPage = async () => {
    if (!activeDoc) return
    const created = await createIssue.mutateAsync({
      title: `Follow up: ${activeDoc.title}`,
      description: `Created from document: ${activeDoc.title} (doc:${activeDoc.id})`,
      projectId: activeDoc.projectId ?? null,
      issueType: 'task',
      priority: 'medium',
      status: 'backlog',
    })
    navigate(`/issues?open=${created.issueKey}`)
  }

  const handleDelete = async () => {
    if (!activeDoc) return
    if (!confirm(`Delete "${activeDoc.title}" and any nested sub-pages?`)) return
    await deleteDoc.mutateAsync(activeDoc.id)
    navigate('/docs')
  }

  if (!activeDocId || (docLoading && !activeDoc)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-3">
        <IconFileText className="h-10 w-10 text-muted-foreground/40" />
        <h1 className="text-lg font-semibold">Knowledge Workspace</h1>
        <p className="text-sm text-muted-foreground max-w-md">
          {docLoading
            ? 'Loading document…'
            : 'Select a page from the sidebar or create your first Notion-style page.'}
        </p>
        {!docLoading && (
          <Button onClick={() => handleCreatePage()}>
            <IconPlus className="h-4 w-4 mr-1.5" />
            New Page
          </Button>
        )}
      </div>
    )
  }

  if (!activeDoc) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">Document not found.</div>
    )
  }

  return (
    <div className="-mx-4 sm:-mx-8 -mt-6 flex flex-col min-h-[calc(100vh-3.5rem)] bg-background">
      {/* Top Breadcrumb Bar (Notion / Troupe style) */}
      <div className="min-h-11 px-3 sm:px-6 py-1.5 border-b border-border flex items-center justify-between gap-2 bg-background/95 sticky top-14 z-20">
        <div className="flex items-center gap-1 text-xs text-muted-foreground min-w-0 flex-1 overflow-hidden">
          {activeProject ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground shrink-0">
              <span
                className="h-2.5 w-2.5 rounded-xs"
                style={{ backgroundColor: activeProject.color }}
              />
              {activeProject.name}
            </span>
          ) : (
            <span className="font-medium text-foreground shrink-0">Personal</span>
          )}

          {breadcrumbs.map((crumb) => (
            <span key={crumb.id} className="inline-flex items-center gap-1 min-w-0">
              <IconChevronRight className="h-3.5 w-3.5 shrink-0" />
              <button
                type="button"
                onClick={() => navigate(`/docs/${crumb.id}`)}
                className="truncate max-w-[140px] hover:text-foreground"
              >
                {crumb.title}
              </button>
            </span>
          ))}

          <IconChevronRight className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate font-medium text-foreground">{title || activeDoc.title}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMcpVisibility((v) => (v === 'private' ? 'mcp_enabled' : 'private'))}
            className="inline-flex items-center gap-1 h-7 px-2 rounded border border-border text-[11px] font-medium hover:bg-secondary/60"
          >
            {mcpVisibility === 'mcp_enabled' ? (
              <>
                <IconWorld className="h-3 w-3 text-emerald-600" />
                <span>MCP Enabled</span>
              </>
            ) : (
              <>
                <IconLock className="h-3 w-3 text-amber-600" />
                <span>Private</span>
              </>
            )}
          </button>

          <Button
            size="sm"
            className="h-7 px-3 text-xs"
            onClick={handleSave}
            disabled={saveState === 'saving'}
          >
            {saveState === 'saving' ? (
              'Saving…'
            ) : saveState === 'saved' ? (
              <>
                <IconCheck className="h-3.5 w-3.5 mr-1" />
                Saved
              </>
            ) : (
              'Save'
            )}
          </Button>

          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            onClick={() => setShowInspector((s) => !s)}
            title="Toggle Details Panel"
          >
            <IconLayoutSidebarRight className="h-4 w-4" />
          </Button>

          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            onClick={handleDelete}
            title="Delete page"
          >
            <IconTrash className="h-4 w-4 text-muted-foreground hover:text-destructive" />
          </Button>
        </div>
      </div>

      {/* Center Canvas + Right Inspector */}
      <div className="flex-1 flex min-h-0">
        <main className="flex-1 overflow-y-auto px-4 sm:px-12 py-6 sm:py-10">
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="space-y-2">
              <input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value)
                  setSaveState('idle')
                }}
                placeholder="Untitled"
                className="w-full text-3xl sm:text-4xl font-bold tracking-tight bg-transparent outline-none border-none text-foreground placeholder:text-muted-foreground/50"
              />
              <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
                {activeDoc.docKey && (
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {activeDoc.docKey}
                  </Badge>
                )}
                <Badge variant="secondary" className="text-[10px] font-medium">
                  {DOC_TYPE_LABELS[docType]}
                </Badge>
                <span>Created {activeDoc.createdAt.toLocaleDateString()}</span>
                <span>·</span>
                <span>Updated {activeDoc.updatedAt.toLocaleDateString()}</span>
                <span>·</span>
                <span>{backlinks.length} backlinks</span>
              </div>
            </div>

            <NotionDocEditor
              docId={activeDoc.id}
              initialBlocksJson={activeDoc.blocksJson}
              initialMarkdown={activeDoc.content}
              onChange={handleEditorChange}
            />

            <div className="xl:hidden border-t border-border pt-6">
              <CommentsSection entityType="document" entityId={activeDoc.id} />
            </div>
          </div>
        </main>

        {/* Right Details / Backlinks / Tasks Inspector (always visible on xl, toggleable drawer on mobile/tablet) */}
        <aside
          className={[
            'flex-col border-l border-border bg-card p-4 space-y-6 text-xs',
            showInspector
              ? 'fixed inset-y-0 right-0 z-40 w-72 shadow-2xl pt-16 overflow-y-auto xl:static xl:z-auto xl:w-68 xl:shadow-none xl:pt-4 xl:bg-card/40 flex'
              : 'hidden xl:flex xl:w-68 xl:bg-card/40',
          ].join(' ')}
        >
          <div className="space-y-3">
            <div className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px]">
              Details
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Space</span>
                <select
                  value={projectId}
                  onChange={(e) => {
                    setProjectId(e.target.value)
                    setSaveState('idle')
                  }}
                  className="h-7 rounded border border-border bg-background px-1.5 text-xs max-w-[140px]"
                >
                  <option value="">Personal</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Type</span>
                <select
                  value={docType}
                  onChange={(e) => {
                    setDocType(e.target.value as DocumentType)
                    setSaveState('idle')
                  }}
                  className="h-7 rounded border border-border bg-background px-1.5 text-xs"
                >
                  {(Object.keys(DOC_TYPE_LABELS) as DocumentType[]).map((t) => (
                    <option key={t} value={t}>
                      {DOC_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">AI Access</span>
                <span className="font-medium">
                  {mcpVisibility === 'mcp_enabled' ? 'MCP Enabled' : 'Private'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Created</span>
                <span className="text-foreground/80">{activeDoc.createdAt.toLocaleString()}</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Updated</span>
                <span className="text-foreground/80">{activeDoc.updatedAt.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px]">
                Backlinks
              </span>
              <span className="text-muted-foreground">{backlinks.length}</span>
            </div>
            {backlinks.length === 0 ? (
              <p className="text-muted-foreground">No backlinks yet.</p>
            ) : (
              <div className="space-y-1">
                {backlinks.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => navigate(`/docs/${b.id}`)}
                    className="w-full text-left flex items-center gap-1.5 rounded px-2 py-1 hover:bg-secondary/60 truncate"
                  >
                    <IconFileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{b.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px]">
                Tasks
              </span>
              <span className="text-muted-foreground">{mentionedIssues.length}</span>
            </div>

            {mentionedIssues.slice(0, 5).map((iss) => (
              <button
                key={iss.id}
                type="button"
                onClick={() => navigate(`/issues?open=${iss.issueKey}`)}
                className="w-full text-left flex items-center justify-between gap-2 rounded px-2 py-1 hover:bg-secondary/60"
              >
                <span className="truncate">{iss.title}</span>
                <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                  {iss.issueKey}
                </span>
              </button>
            ))}

            <button
              type="button"
              onClick={handleCreateIssueFromPage}
              className="w-full text-left flex items-center gap-1.5 rounded px-2 py-1.5 text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
            >
              <IconPlus className="h-3.5 w-3.5" />
              <span>New task from this page</span>
            </button>
          </div>

          <div className="border-t border-border pt-4">
            <CommentsSection entityType="document" entityId={activeDoc.id} compact />
          </div>
        </aside>
      </div>
    </div>
  )
}
