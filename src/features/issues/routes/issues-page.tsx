import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  IconCalendar,
  IconCircle,
  IconCircleCheck,
  IconCircleDot,
  IconClock,
  IconLayoutKanban,
  IconList,
  IconPlus,
  IconSearch,
} from '@tabler/icons-react'
import { Badge } from '@/components/ui/badge'
import {
  useCreateIssue,
  useIssues,
  useSpaceProjects,
  useUpdateIssue,
} from '@/features/workspace/hooks/use-workspace'
import { IssueDetailDrawer } from '../components/issue-detail-drawer'
import {
  ISSUE_STATUS_LABELS,
  ISSUE_TYPE_LABELS,
  PRIORITY_LABELS,
  type Issue,
  type IssueStatus,
} from '@/lib/types'

const WORKFLOW_STATUSES: IssueStatus[] = ['backlog', 'in_progress', 'review', 'done']

function StatusIcon({ status }: { status: IssueStatus }) {
  if (status === 'done') return <IconCircleCheck className="h-4 w-4 text-emerald-600 shrink-0" />
  if (status === 'in_progress' || status === 'review') {
    return <IconCircleDot className="h-4 w-4 text-amber-500 shrink-0" />
  }
  return <IconCircle className="h-4 w-4 text-muted-foreground shrink-0" />
}

export function IssuesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: projects = [] } = useSpaceProjects()

  const initialProject = searchParams.get('project') || ''
  const initialOpen = searchParams.get('open') || null

  const [projectFilter, setProjectFilter] = useState<string>(initialProject)
  const [searchQuery, setSearchQuery] = useState('')
  const [view, setView] = useState<'list' | 'board' | 'calendar'>('list')
  const [selectedIssueKey, setSelectedIssueKey] = useState<string | null>(initialOpen)
  const [inlineDrafts, setInlineDrafts] = useState<Record<string, string>>({})

  useEffect(() => {
    const p = searchParams.get('project') || ''
    setProjectFilter(p)
  }, [searchParams])

  const { data: rawIssues = [], isLoading } = useIssues(
    projectFilter ? { projectId: projectFilter } : undefined
  )
  const createIssue = useCreateIssue()
  const updateIssue = useUpdateIssue()

  const issues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return rawIssues
    return rawIssues.filter(
      (i) => i.title.toLowerCase().includes(q) || i.issueKey.toLowerCase().includes(q)
    )
  }, [rawIssues, searchQuery])

  const activeProject = useMemo(
    () => projects.find((p) => p.id === projectFilter),
    [projects, projectFilter]
  )

  const issuesByStatus = useMemo(() => {
    const grouped: Record<IssueStatus, Issue[]> = {
      backlog: [],
      in_progress: [],
      review: [],
      done: [],
      cancelled: [],
    }
    for (const issue of issues) {
      grouped[issue.status]?.push(issue)
    }
    return grouped
  }, [issues])

  const issuesByDueDate = useMemo(() => {
    const map = new Map<string, Issue[]>()
    for (const issue of issues) {
      const key = issue.dueDate || 'Unscheduled'
      const arr = map.get(key) ?? []
      arr.push(issue)
      map.set(key, arr)
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b))
  }, [issues])

  const handleInlineCreate = async (status: IssueStatus) => {
    const title = (inlineDrafts[status] || '').trim()
    if (!title) return
    await createIssue.mutateAsync({
      title,
      projectId: projectFilter || null,
      issueType: 'task',
      priority: 'medium',
      status,
    })
    setInlineDrafts((prev) => ({ ...prev, [status]: '' }))
  }

  return (
    <div className="-mx-4 sm:-mx-8 -mt-6 flex flex-col min-h-[calc(100vh-3.5rem)] bg-background">
      {/* Top Breadcrumb Bar */}
      <div className="h-11 px-6 border-b border-border flex items-center gap-2 text-xs text-muted-foreground">
        {activeProject ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span
              className="h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: activeProject.color }}
            />
            {activeProject.name}
          </span>
        ) : (
          <span className="font-medium text-foreground">All Spaces</span>
        )}
        <span>/</span>
        <span className="font-medium text-foreground">Tasks</span>
      </div>

      {/* View Switcher + Filter Toolbar (Reference Image 2) */}
      <div className="px-6 py-3 border-b border-border flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-md bg-secondary/50 p-0.5">
            <button
              type="button"
              onClick={() => setView('list')}
              className={[
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors',
                view === 'list'
                  ? 'bg-background shadow-2xs text-foreground'
                  : 'text-muted-foreground',
              ].join(' ')}
            >
              <IconList className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setView('board')}
              className={[
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors',
                view === 'board'
                  ? 'bg-background shadow-2xs text-foreground'
                  : 'text-muted-foreground',
              ].join(' ')}
            >
              <IconLayoutKanban className="h-3.5 w-3.5" />
              Board
            </button>
            <button
              type="button"
              onClick={() => setView('calendar')}
              className={[
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors',
                view === 'calendar'
                  ? 'bg-background shadow-2xs text-foreground'
                  : 'text-muted-foreground',
              ].join(' ')}
            >
              <IconCalendar className="h-3.5 w-3.5" />
              Calendar
            </button>
          </div>

          <span className="text-xs text-muted-foreground ml-1">{issues.length} tasks</span>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <IconSearch className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks..."
              className="h-8 w-full sm:w-56 rounded-md border border-border bg-background pl-8 pr-3 text-xs outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <select
            value={projectFilter}
            onChange={(e) => {
              const val = e.target.value
              setProjectFilter(val)
              if (val) setSearchParams({ project: val })
              else setSearchParams({})
            }}
            className="h-8 rounded-md border border-border bg-background px-2 text-xs"
          >
            <option value="">All Spaces</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.projectKey}] {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {isLoading ? (
          <div className="text-sm text-muted-foreground py-8">Loading tasks…</div>
        ) : view === 'list' ? (
          <div className="space-y-6">
            {WORKFLOW_STATUSES.map((status) => {
              const group = issuesByStatus[status]
              return (
                <div key={status} className="space-y-1">
                  <div className="flex items-center justify-between py-1.5 border-b border-border/80">
                    <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <StatusIcon status={status} />
                      <span>{ISSUE_STATUS_LABELS[status]}</span>
                      <span className="text-muted-foreground font-normal">{group.length}</span>
                    </div>
                    <div className="hidden sm:grid grid-cols-[80px_80px_80px] gap-4 text-[11px] text-muted-foreground pr-2">
                      <span>Type</span>
                      <span>Priority</span>
                      <span className="text-right">Worklog</span>
                    </div>
                  </div>

                  <div className="divide-y divide-border/50">
                    {group.map((issue) => (
                      <div
                        key={issue.id}
                        onClick={() => setSelectedIssueKey(issue.issueKey)}
                        className="flex items-center justify-between gap-4 py-2 px-1 hover:bg-secondary/40 rounded cursor-pointer text-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <StatusIcon status={issue.status} />
                          <span className="font-mono text-xs text-muted-foreground shrink-0">
                            {issue.issueKey}
                          </span>
                          <span className="truncate font-medium">{issue.title}</span>
                        </div>

                        <div className="hidden sm:grid grid-cols-[80px_80px_80px] gap-4 items-center text-xs text-muted-foreground pr-2 shrink-0">
                          <span>{ISSUE_TYPE_LABELS[issue.issueType]}</span>
                          <span>{PRIORITY_LABELS[issue.priority]}</span>
                          <span className="text-right font-mono">
                            {issue.totalLoggedMinutes ? `${issue.totalLoggedMinutes}m` : '—'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Inline + Add task (Reference Image 2) */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void handleInlineCreate(status)
                    }}
                    className="flex items-center gap-2 pl-1 pt-1"
                  >
                    <IconPlus className="h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      value={inlineDrafts[status] || ''}
                      onChange={(e) =>
                        setInlineDrafts((prev) => ({ ...prev, [status]: e.target.value }))
                      }
                      placeholder={`Add task to ${ISSUE_STATUS_LABELS[status]}…`}
                      className="flex-1 h-7 bg-transparent text-xs outline-none placeholder:text-muted-foreground/70"
                    />
                  </form>
                </div>
              )
            })}
          </div>
        ) : view === 'board' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {WORKFLOW_STATUSES.map((col) => (
              <div key={col} className="rounded-lg border border-border bg-card/60 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <StatusIcon status={col} />
                    {ISSUE_STATUS_LABELS[col]}
                  </span>
                  <Badge variant="secondary" className="text-[11px]">
                    {issuesByStatus[col].length}
                  </Badge>
                </div>

                <div className="space-y-2">
                  {issuesByStatus[col].map((issue) => (
                    <div
                      key={issue.id}
                      onClick={() => setSelectedIssueKey(issue.issueKey)}
                      className="rounded-md border border-border bg-card p-3 space-y-2 cursor-pointer hover:border-primary/50"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {issue.issueKey}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {PRIORITY_LABELS[issue.priority]}
                        </Badge>
                      </div>
                      <div className="text-sm font-medium">{issue.title}</div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>{ISSUE_TYPE_LABELS[issue.issueType]}</span>
                        <div className="flex items-center gap-2">
                          {Boolean(issue.totalLoggedMinutes) && (
                            <span className="inline-flex items-center gap-0.5">
                              <IconClock className="h-3 w-3" />
                              {issue.totalLoggedMinutes}m
                            </span>
                          )}
                          <select
                            value={issue.status}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              updateIssue.mutate({
                                idOrKey: issue.issueKey,
                                status: e.target.value as IssueStatus,
                              })
                            }
                            className="rounded border border-border bg-background px-1 py-0.5 text-[10px]"
                          >
                            {WORKFLOW_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {ISSUE_STATUS_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {issuesByDueDate.map(([date, dayIssues]) => (
              <div key={date} className="rounded-lg border border-border bg-card p-4 space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {date}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {dayIssues.map((issue) => (
                    <div
                      key={issue.id}
                      onClick={() => setSelectedIssueKey(issue.issueKey)}
                      className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm cursor-pointer hover:bg-secondary/40"
                    >
                      <span className="truncate">
                        <span className="font-mono text-xs text-muted-foreground mr-2">
                          {issue.issueKey}
                        </span>
                        {issue.title}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {ISSUE_STATUS_LABELS[issue.status]}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <IssueDetailDrawer issueKey={selectedIssueKey} onClose={() => setSelectedIssueKey(null)} />
    </div>
  )
}
