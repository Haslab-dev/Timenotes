import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns'
import {
  IconBook,
  IconChevronLeft,
  IconChevronRight,
  IconCircleCheck,
  IconClock,
  IconFileText,
  IconPlayerPlay,
  IconPlus,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  useDocuments,
  useIssues,
  useSpaceProjects,
  useWorklogs,
} from '@/features/workspace/hooks/use-workspace'
import { useActiveTimer } from '@/features/timesheet/hooks/use-active-timer'
import { IssueDetailDrawer } from '@/features/issues/components/issue-detail-drawer'
import {
  ISSUE_STATUS_LABELS,
  type Issue,
  type WorklogEntry,
  type WorkspaceDocument,
} from '@/lib/types'

function toDateKey(date: Date | string): string {
  if (typeof date === 'string') return date.slice(0, 10)
  return format(date, 'yyyy-MM-dd')
}

export function UnifiedOverviewPage() {
  const navigate = useNavigate()
  const { startTimer, activeTimer } = useActiveTimer()

  const { data: projects = [] } = useSpaceProjects()
  const { data: documents = [] } = useDocuments()
  const { data: issues = [] } = useIssues()
  const { data: worklogs = [] } = useWorklogs()

  const [currentMonth, setCurrentMonth] = useState(() => new Date())
  const [selectedDay, setSelectedDay] = useState(() => new Date())
  const [selectedIssueKey, setSelectedIssueKey] = useState<string | null>(null)
  const [activityTab, setActivityTab] = useState<'all' | 'tasks' | 'time' | 'docs'>('all')
  const [page, setPage] = useState(1)

  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])

  const today = useMemo(() => new Date(), [])
  const todayKey = format(today, 'yyyy-MM-dd')
  const selectedKey = format(selectedDay, 'yyyy-MM-dd')

  // Aggregate all activity by YYYY-MM-DD
  const activityByDay = useMemo(() => {
    const map = new Map<
      string,
      { issues: Issue[]; docs: WorkspaceDocument[]; worklogs: WorklogEntry[]; totalMinutes: number }
    >()

    const ensure = (key: string) => {
      let entry = map.get(key)
      if (!entry) {
        entry = { issues: [], docs: [], worklogs: [], totalMinutes: 0 }
        map.set(key, entry)
      }
      return entry
    }

    for (const iss of issues) {
      if (iss.dueDate) {
        ensure(iss.dueDate.slice(0, 10)).issues.push(iss)
      }
    }

    for (const doc of documents) {
      const key = toDateKey(doc.updatedAt || doc.createdAt)
      ensure(key).docs.push(doc)
    }

    for (const w of worklogs) {
      const key = toDateKey(w.startTime)
      const bucket = ensure(key)
      bucket.worklogs.push(w)
      bucket.totalMinutes += Number(w.duration) || 0
    }

    return map
  }, [issues, documents, worklogs])

  const stats = useMemo(() => {
    const todayBucket = activityByDay.get(todayKey)
    const todayMin = todayBucket?.totalMinutes ?? 0
    const weekStart = startOfWeek(today)
    let weekMin = 0
    for (const w of worklogs) {
      if (w.startTime >= weekStart) weekMin += Number(w.duration) || 0
    }
    const openIssues = issues.filter((i) => i.status !== 'done' && i.status !== 'cancelled').length
    return {
      todayFormatted: `${Math.floor(todayMin / 60)}h ${todayMin % 60}m`,
      weekFormatted: `${Math.floor(weekMin / 60)}h ${weekMin % 60}m`,
      openIssues,
      totalDocs: documents.length,
    }
  }, [activityByDay, todayKey, today, worklogs, issues, documents.length])

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth))
    const end = endOfWeek(endOfMonth(currentMonth))
    return eachDayOfInterval({ start, end })
  }, [currentMonth])

  const selectedActivity = activityByDay.get(selectedKey) ?? {
    issues: [],
    docs: [],
    worklogs: [],
    totalMinutes: 0,
  }

  const pageSize = activityTab === 'all' ? 4 : 7
  const activeListCount =
    activityTab === 'tasks'
      ? selectedActivity.issues.length
      : activityTab === 'time'
        ? selectedActivity.worklogs.length
        : selectedActivity.docs.length
  const totalPages = Math.max(1, Math.ceil(activeListCount / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedDocs = selectedActivity.docs.slice((safePage - 1) * pageSize, safePage * pageSize)
  const pagedIssues =
    activityTab === 'tasks'
      ? selectedActivity.issues.slice((safePage - 1) * pageSize, safePage * pageSize)
      : selectedActivity.issues.slice(0, 4)
  const pagedWorklogs =
    activityTab === 'time'
      ? selectedActivity.worklogs.slice((safePage - 1) * pageSize, safePage * pageSize)
      : selectedActivity.worklogs.slice(0, 4)

  const selectDay = (day: Date) => {
    setSelectedDay(day)
    setPage(1)
  }

  return (
    <div className="space-y-5">
      {/* Header + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Overview & Activity</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Unified calendar for your notes, docs, books, scheduled tasks, and timesheet.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!activeTimer && (
            <Button size="sm" variant="tertiary" onClick={() => startTimer(undefined, '')}>
              <IconPlayerPlay className="h-3.5 w-3.5 mr-1" />
              Focus
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => navigate('/issues')}>
            <IconPlus className="h-3.5 w-3.5 mr-1" />
            Task
          </Button>
          <Button size="sm" onClick={() => navigate('/docs')}>
            <IconPlus className="h-3.5 w-3.5 mr-1" />
            Doc
          </Button>
        </div>
      </div>

      {/* Compact Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-border bg-card px-4 py-3">
          <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            Tracked Today
          </div>
          <div className="text-xl font-bold tabular-nums mt-0.5">{stats.todayFormatted}</div>
        </div>
        <div className="rounded-lg border border-border bg-card px-4 py-3">
          <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            This Week
          </div>
          <div className="text-xl font-bold tabular-nums mt-0.5">{stats.weekFormatted}</div>
        </div>
        <div
          onClick={() => navigate('/issues')}
          className="rounded-lg border border-border bg-card px-4 py-3 cursor-pointer hover:border-primary/40 transition-colors"
        >
          <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            Open Tasks
          </div>
          <div className="text-xl font-bold tabular-nums mt-0.5">{stats.openIssues}</div>
        </div>
        <div
          onClick={() => navigate('/docs')}
          className="rounded-lg border border-border bg-card px-4 py-3 cursor-pointer hover:border-primary/40 transition-colors"
        >
          <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            Knowledge Docs
          </div>
          <div className="text-xl font-bold tabular-nums mt-0.5">{stats.totalDocs}</div>
        </div>
      </div>

      {/* Combined Activity Calendar + Day Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
        {/* Monthly Activity Calendar */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <h2 className="text-sm font-semibold">{format(currentMonth, 'MMMM yyyy')}</h2>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2.5 text-xs"
                onClick={() => {
                  const now = new Date()
                  setCurrentMonth(now)
                  selectDay(now)
                }}
              >
                Today
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
              >
                <IconChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
              >
                <IconChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-border bg-secondary/30 text-[11px] font-medium text-muted-foreground text-center py-1.5">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-border/60">
            {calendarDays.map((day) => {
              const key = format(day, 'yyyy-MM-dd')
              const bucket = activityByDay.get(key)
              const isToday = isSameDay(day, today)
              const isSelected = isSameDay(day, selectedDay)
              const inMonth = isSameMonth(day, currentMonth)

              const hasIssues = Boolean(bucket?.issues.length)
              const hasDocs = Boolean(bucket?.docs.length)
              const hasTime = Boolean(bucket?.totalMinutes)

              return (
                <div
                  key={key}
                  onClick={() => selectDay(day)}
                  className={[
                    'min-h-[68px] sm:min-h-[92px] p-1.5 cursor-pointer transition-colors flex flex-col gap-1',
                    !inMonth ? 'bg-secondary/20 text-muted-foreground/50' : 'bg-card',
                    isSelected
                      ? 'ring-1 ring-inset ring-primary bg-primary/5'
                      : 'hover:bg-secondary/30',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={[
                        'text-[11px] font-medium w-5 h-5 inline-flex items-center justify-center rounded-full',
                        isToday ? 'bg-primary text-primary-foreground' : '',
                      ].join(' ')}
                    >
                      {format(day, 'd')}
                    </span>

                    {/* Mobile Activity Dots */}
                    <div className="flex sm:hidden items-center gap-0.5">
                      {hasIssues && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                      {hasDocs && <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />}
                      {hasTime && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                    </div>
                  </div>

                  {/* Desktop Activity Pills */}
                  <div className="hidden sm:flex flex-col gap-0.5 text-[10px]">
                    {hasTime && bucket && (
                      <div className="truncate rounded px-1.5 py-0.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium">
                        {Math.floor(bucket.totalMinutes / 60)}h {bucket.totalMinutes % 60}m
                      </div>
                    )}
                    {hasIssues && bucket && (
                      <div className="truncate rounded px-1.5 py-0.5 bg-amber-500/10 text-amber-800 dark:text-amber-300 font-medium">
                        {bucket.issues.length} {bucket.issues.length === 1 ? 'Task' : 'Tasks'}
                      </div>
                    )}
                    {hasDocs && bucket && (
                      <div className="truncate rounded px-1.5 py-0.5 bg-secondary text-secondary-foreground font-medium">
                        {bucket.docs.length} {bucket.docs.length === 1 ? 'Doc' : 'Docs'}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right Day Activity Inspector (Fixed Height + Tabs + Pagination) */}
        <aside className="rounded-xl border border-border bg-card p-4 flex flex-col gap-3 lg:h-[560px]">
          <div className="flex items-center justify-between border-b border-border pb-2.5 shrink-0">
            <div>
              <h3 className="text-sm font-semibold">{format(selectedDay, 'EEEE, MMM d')}</h3>
              <p className="text-[11px] text-muted-foreground">Day Activity</p>
            </div>
            <Badge variant="secondary" className="font-mono text-xs">
              {Math.floor(selectedActivity.totalMinutes / 60)}h {selectedActivity.totalMinutes % 60}
              m
            </Badge>
          </div>

          {/* Compact Filter Tabs */}
          <div className="grid grid-cols-4 gap-1 rounded-md bg-secondary/50 p-0.5 text-[11px] shrink-0">
            {(
              [
                ['all', 'All'],
                ['tasks', `Tasks (${selectedActivity.issues.length})`],
                ['time', `Time (${selectedActivity.worklogs.length})`],
                ['docs', `Docs (${selectedActivity.docs.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActivityTab(key)
                  setPage(1)
                }}
                className={[
                  'py-1 px-1 rounded font-medium truncate transition-colors',
                  activityTab === key
                    ? 'bg-background shadow-2xs text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Scrollable Fixed-Height Body */}
          <div className="flex-1 overflow-y-auto space-y-4 pr-0.5 min-h-0">
            {(activityTab === 'all' || activityTab === 'tasks') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <IconCircleCheck className="h-3.5 w-3.5" />
                    Tasks ({selectedActivity.issues.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/issues?view=calendar')}
                    className="hover:text-foreground"
                  >
                    + Add
                  </button>
                </div>

                {selectedActivity.issues.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No tasks scheduled.</p>
                ) : (
                  <div className="space-y-1.5">
                    {pagedIssues.map((iss) => (
                      <button
                        key={iss.id}
                        type="button"
                        onClick={() => setSelectedIssueKey(iss.issueKey)}
                        className="w-full text-left rounded-md border border-border px-2.5 py-2 text-xs hover:border-primary/50 space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {iss.issueKey}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {ISSUE_STATUS_LABELS[iss.status]}
                          </Badge>
                        </div>
                        <div className="font-medium truncate">{iss.title}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(activityTab === 'all' || activityTab === 'time') && (
              <div className="space-y-2 border-t border-border pt-3 first:border-t-0 first:pt-0">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <IconClock className="h-3.5 w-3.5" />
                    Timesheet ({selectedActivity.worklogs.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/timesheet')}
                    className="hover:text-foreground"
                  >
                    View all
                  </button>
                </div>

                {selectedActivity.worklogs.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No time tracked.</p>
                ) : (
                  <div className="space-y-1.5">
                    {pagedWorklogs.map((w) => {
                      const proj = projectById.get(w.projectId)
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => navigate(`/timesheet/${w.id}`)}
                          className="w-full text-left flex items-center justify-between rounded-md border border-border px-2.5 py-2 text-xs gap-2 hover:border-primary/50"
                        >
                          <div className="min-w-0">
                            <div className="font-medium truncate">
                              {w.description || proj?.name || 'Work session'}
                            </div>
                            {proj && (
                              <div className="text-[10px] text-muted-foreground">
                                [{proj.projectKey}] {proj.name}
                              </div>
                            )}
                          </div>
                          <Badge variant="secondary" className="font-mono text-[10px] shrink-0">
                            {w.duration}m
                          </Badge>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {(activityTab === 'all' || activityTab === 'docs') && (
              <div className="space-y-2 border-t border-border pt-3 first:border-t-0 first:pt-0">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <IconFileText className="h-3.5 w-3.5" />
                    Docs & Notes ({selectedActivity.docs.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/docs')}
                    className="hover:text-foreground"
                  >
                    + New
                  </button>
                </div>

                {selectedActivity.docs.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No docs created or edited.</p>
                ) : (
                  <div className="space-y-1.5">
                    {pagedDocs.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() =>
                          navigate(doc.docType === 'book' ? `/books/${doc.id}` : `/docs/${doc.id}`)
                        }
                        className="w-full text-left flex items-center justify-between rounded-md border border-border px-2.5 py-2 text-xs hover:border-primary/50 gap-2"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {doc.docType === 'book' ? (
                            <IconBook className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          ) : (
                            <IconFileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          )}
                          <span className="truncate font-medium">{doc.title}</span>
                        </div>
                        {doc.docKey && (
                          <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                            {doc.docKey}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Pagination Footer */}
          {totalPages > 1 && (
            <div className="pt-2 border-t border-border flex items-center justify-between text-[11px] shrink-0">
              <Button
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[11px]"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </Button>
              <span className="text-muted-foreground tabular-nums">
                Page {safePage} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[11px]"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          )}
        </aside>
      </div>

      <IssueDetailDrawer issueKey={selectedIssueKey} onClose={() => setSelectedIssueKey(null)} />
    </div>
  )
}
