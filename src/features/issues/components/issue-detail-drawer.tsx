import { useState } from 'react'
import { createPortal } from 'react-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  IconClock,
  IconFileText,
  IconLink,
  IconLock,
  IconPlayerPlay,
  IconWorld,
  IconX,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  useCreateIssueLink,
  useDocuments,
  useIssueDetail,
  useLogWork,
  useSpaceProjects,
  useUpdateIssue,
} from '@/features/workspace/hooks/use-workspace'
import { useActiveTimer } from '@/features/timesheet/hooks/use-active-timer'
import { CommentsSection } from '@/features/workspace/components/comments-section'
import {
  ISSUE_STATUS_LABELS,
  ISSUE_TYPE_LABELS,
  PRIORITY_LABELS,
  type IssuePriority,
  type IssueStatus,
  type IssueType,
  type McpVisibility,
} from '@/lib/types'

interface IssueDetailDrawerProps {
  issueKey: string | null
  onClose: () => void
}

export function IssueDetailDrawer({ issueKey, onClose }: IssueDetailDrawerProps) {
  const { data, isLoading } = useIssueDetail(issueKey ?? undefined)
  const { data: docs = [] } = useDocuments()
  const { data: projects = [] } = useSpaceProjects()
  const updateIssue = useUpdateIssue()
  const logWork = useLogWork()
  const createLink = useCreateIssueLink()
  const { startTimer, activeTimer } = useActiveTimer()

  const [workMinutes, setWorkMinutes] = useState('30')
  const [workNote, setWorkNote] = useState('')
  const [selectedDocId, setSelectedDocId] = useState('')

  if (!issueKey) return null

  const issue = data?.issue
  const worklogs = data?.worklogs ?? []
  const links = data?.links ?? []
  const totalMinutes = worklogs.reduce((sum, w) => sum + w.duration, 0)
  const project = projects.find((p) => p.id === issue?.projectId)
  const docById = new Map(docs.map((d) => [d.id, d]))

  const handleToggleMcp = () => {
    if (!issue) return
    const next: McpVisibility = issue.mcpVisibility === 'private' ? 'mcp_enabled' : 'private'
    updateIssue.mutate({ idOrKey: issue.issueKey, mcpVisibility: next })
  }

  const handleLogWork = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!issue || !issue.projectId) return
    const minutes = Math.max(1, Number.parseInt(workMinutes, 10) || 30)
    const end = new Date()
    const start = new Date(end.getTime() - minutes * 60_000)

    await logWork.mutateAsync({
      projectId: issue.projectId,
      issueId: issue.id,
      description: workNote.trim() || `${issue.issueKey}: ${issue.title}`,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      duration: minutes,
    })
    setWorkNote('')
  }

  const handleLinkDoc = async () => {
    if (!issue || !selectedDocId) return
    await createLink.mutateAsync({
      sourceIssueId: issue.id,
      targetDocumentId: selectedDocId,
      linkType: 'documents',
    })
    setSelectedDocId('')
  }

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-foreground/20 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-card border-l border-border h-full flex flex-col shadow-2xl"
      >
        {/* Top Breadcrumb Header */}
        <div className="h-12 flex items-center justify-between px-5 border-b border-border shrink-0">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {project && (
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <span
                  className="h-2.5 w-2.5 rounded-xs"
                  style={{ backgroundColor: project.color }}
                />
                {project.name}
              </span>
            )}
            <span>/</span>
            <span className="font-mono font-semibold text-foreground">{issueKey}</span>
          </div>

          <div className="flex items-center gap-2">
            {issue && (
              <button
                type="button"
                onClick={handleToggleMcp}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-border text-[11px] hover:bg-secondary/60"
              >
                {issue.mcpVisibility === 'mcp_enabled' ? (
                  <>
                    <IconWorld className="h-3 w-3 text-emerald-600" />
                    MCP Enabled
                  </>
                ) : (
                  <>
                    <IconLock className="h-3 w-3 text-amber-600" />
                    Private
                  </>
                )}
              </button>
            )}
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
              <IconX className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {isLoading || !issue ? (
          <div className="p-6 text-sm text-muted-foreground">Loading issue…</div>
        ) : (
          <div className="flex-1 flex flex-col lg:grid lg:grid-cols-[1fr_300px] min-h-0 overflow-y-auto lg:overflow-hidden">
            {/* Left Main Column */}
            <div className="lg:overflow-y-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                {issue.title}
              </h2>

              {/* Responsive Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs border-y border-border py-3.5 sm:py-4">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <select
                    value={issue.status}
                    onChange={(e) =>
                      updateIssue.mutate({
                        idOrKey: issue.issueKey,
                        status: e.target.value as IssueStatus,
                      })
                    }
                    className="h-7 rounded border border-border bg-background px-2 text-xs font-medium"
                  >
                    {(Object.keys(ISSUE_STATUS_LABELS) as IssueStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {ISSUE_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Priority</span>
                  <select
                    value={issue.priority}
                    onChange={(e) =>
                      updateIssue.mutate({
                        idOrKey: issue.issueKey,
                        priority: e.target.value as IssuePriority,
                      })
                    }
                    className="h-7 rounded border border-border bg-background px-2 text-xs font-medium"
                  >
                    {(Object.keys(PRIORITY_LABELS) as IssuePriority[]).map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Type</span>
                  <select
                    value={issue.issueType}
                    onChange={(e) =>
                      updateIssue.mutate({
                        idOrKey: issue.issueKey,
                        issueType: e.target.value as IssueType,
                      })
                    }
                    className="h-7 rounded border border-border bg-background px-2 text-xs font-medium"
                  >
                    {(Object.keys(ISSUE_TYPE_LABELS) as IssueType[]).map((t) => (
                      <option key={t} value={t}>
                        {ISSUE_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Focus Timer</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-7 px-2.5 text-xs"
                    disabled={Boolean(activeTimer)}
                    onClick={() => startTimer(issue.projectId, `${issue.issueKey}: ${issue.title}`)}
                  >
                    <IconPlayerPlay className="h-3 w-3 mr-1" />
                    {activeTimer ? 'Running' : 'Start Timer'}
                  </Button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Created</span>
                  <span className="text-foreground/80">{issue.createdAt.toLocaleString()}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Updated</span>
                  <span className="text-foreground/80">{issue.updatedAt.toLocaleString()}</span>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Description
                </div>
                {issue.description ? (
                  <div className="prose prose-sm max-w-none dark:prose-invert text-foreground/90 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:bg-secondary">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{issue.description}</ReactMarkdown>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No description provided.</p>
                )}
              </div>

              {/* Mentioned in / Linked Knowledge Docs */}
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Linked Knowledge ({links.length})
                  </span>
                </div>

                <div className="flex gap-2">
                  <select
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                    className="flex-1 h-8 rounded-md border border-border bg-background px-2 text-xs"
                  >
                    <option value="">Link a page or ADR…</option>
                    {docs.map((d) => (
                      <option key={d.id} value={d.id}>
                        [{d.docType.toUpperCase()}] {d.title}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleLinkDoc}
                    disabled={!selectedDocId}
                  >
                    <IconLink className="h-3.5 w-3.5 mr-1" />
                    Link
                  </Button>
                </div>

                <div className="space-y-2">
                  {links.map((l) => {
                    const doc = l.targetDocumentId ? docById.get(l.targetDocumentId) : undefined
                    return (
                      <div
                        key={l.id}
                        className="rounded-lg border border-border bg-background/60 p-3 flex items-center gap-2.5 text-xs"
                      >
                        <IconFileText className="h-4 w-4 text-muted-foreground shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="font-medium truncate">
                            {doc ? doc.title : l.targetDocumentId || l.targetIssueId}
                          </div>
                          <div className="text-[11px] text-muted-foreground capitalize">
                            {l.linkType.replace('_', ' ')}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Right Activity & Worklog Feed */}
            <aside className="border-t lg:border-t-0 lg:border-l border-border bg-background/40 p-4 sm:p-5 flex flex-col gap-4 lg:overflow-y-auto shrink-0">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Activity & Worklog
                </span>
                <Badge variant="secondary" className="text-[11px] font-mono">
                  {totalMinutes}m
                </Badge>
              </div>

              {issue.projectId ? (
                <form
                  onSubmit={handleLogWork}
                  className="rounded-lg border border-border bg-card p-3 space-y-2"
                >
                  <div className="text-xs font-medium flex items-center gap-1.5">
                    <IconClock className="h-3.5 w-3.5 text-muted-foreground" />
                    Log Work
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      value={workMinutes}
                      onChange={(e) => setWorkMinutes(e.target.value)}
                      className="w-16 shrink-0 h-7 rounded border border-border bg-background px-2 text-xs"
                      placeholder="Min"
                    />
                    <input
                      type="text"
                      value={workNote}
                      onChange={(e) => setWorkNote(e.target.value)}
                      className="min-w-0 flex-1 h-7 rounded border border-border bg-background px-2 text-xs"
                      placeholder="Work note…"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full h-7 text-xs"
                    disabled={logWork.isPending}
                  >
                    Record Worklog
                  </Button>
                </form>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Assign this issue to a Project to log work entries.
                </p>
              )}

              <div className="space-y-3">
                {worklogs.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No worklogs yet.</p>
                ) : (
                  worklogs.map((w) => (
                    <div key={w.id} className="text-xs space-y-0.5 border-l-2 border-border pl-3">
                      <div className="font-medium text-foreground">Logged {w.duration}m</div>
                      <div className="text-muted-foreground">
                        {w.description || 'Focus session'}
                      </div>
                      <div className="text-[10px] text-muted-foreground/80">
                        {w.startTime.toLocaleString()}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="border-t border-border pt-4">
                <CommentsSection entityType="issue" entityId={issue.id} compact />
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
