import { useMemo, useState } from 'react'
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
import { IconChevronLeft, IconChevronRight, IconClock } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ISSUE_STATUS_LABELS, PRIORITY_LABELS, type Issue, type SpaceProject } from '@/lib/types'

interface IssueCalendarViewProps {
  issues: Issue[]
  projects: SpaceProject[]
  onSelectIssue: (issueKey: string) => void
}

export function IssueCalendarView({ issues, projects, onSelectIssue }: IssueCalendarViewProps) {
  const [currentMonth, setCurrentMonth] = useState(() => new Date())
  const [selectedDay, setSelectedDay] = useState(() => new Date())

  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])

  const issuesByDateKey = useMemo(() => {
    const map = new Map<string, Issue[]>()
    for (const issue of issues) {
      if (!issue.dueDate) continue
      const key = issue.dueDate.slice(0, 10)
      const list = map.get(key) ?? []
      list.push(issue)
      map.set(key, list)
    }
    return map
  }, [issues])

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth))
    const end = endOfWeek(endOfMonth(currentMonth))
    return eachDayOfInterval({ start, end })
  }, [currentMonth])

  const selectedKey = format(selectedDay, 'yyyy-MM-dd')
  const selectedDayIssues = issuesByDateKey.get(selectedKey) ?? []
  const unscheduledIssues = useMemo(() => issues.filter((i) => !i.dueDate), [issues])
  const today = new Date()

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4">
      {/* Monthly Calendar Grid */}
      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h2 className="text-sm font-semibold">{format(currentMonth, 'MMMM yyyy')}</h2>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              onClick={() => {
                const now = new Date()
                setCurrentMonth(now)
                setSelectedDay(now)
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
            const dayIssues = issuesByDateKey.get(key) ?? []
            const isToday = isSameDay(day, today)
            const isSelected = isSameDay(day, selectedDay)
            const inMonth = isSameMonth(day, currentMonth)

            return (
              <div
                key={key}
                onClick={() => setSelectedDay(day)}
                className={[
                  'min-h-[74px] sm:min-h-[96px] p-1.5 cursor-pointer transition-colors flex flex-col gap-1',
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
                  {dayIssues.length > 0 && (
                    <span className="sm:hidden h-1.5 w-1.5 rounded-full bg-primary" />
                  )}
                </div>

                <div className="hidden sm:flex flex-col gap-0.5 overflow-hidden">
                  {dayIssues.slice(0, 3).map((iss) => {
                    const proj = iss.projectId ? projectById.get(iss.projectId) : undefined
                    return (
                      <button
                        key={iss.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectIssue(iss.issueKey)
                        }}
                        className="w-full text-left truncate rounded px-1.5 py-0.5 text-[10px] font-medium bg-secondary/80 hover:bg-secondary text-foreground flex items-center gap-1"
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: proj?.color || '#334e8c' }}
                        />
                        <span className="truncate">
                          {iss.dueTime ? `${iss.dueTime} ` : ''}
                          {iss.title}
                        </span>
                      </button>
                    )
                  })}
                  {dayIssues.length > 3 && (
                    <span className="text-[10px] text-muted-foreground px-1">
                      +{dayIssues.length - 3} more
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Selected Day Agenda + Unscheduled */}
      <aside className="space-y-4">
        <div className="rounded-lg border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <div className="text-xs font-semibold">{format(selectedDay, 'EEEE, MMM d, yyyy')}</div>
            <Badge variant="secondary" className="text-[10px]">
              {selectedDayIssues.length}
            </Badge>
          </div>

          {selectedDayIssues.length === 0 ? (
            <p className="text-xs text-muted-foreground">No scheduled tasks on this date.</p>
          ) : (
            <div className="space-y-2">
              {selectedDayIssues.map((iss) => (
                <div
                  key={iss.id}
                  onClick={() => onSelectIssue(iss.issueKey)}
                  className="rounded-md border border-border p-2.5 text-xs space-y-1 cursor-pointer hover:border-primary/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {iss.issueKey}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {PRIORITY_LABELS[iss.priority]}
                    </Badge>
                  </div>
                  <div className="font-medium text-foreground">{iss.title}</div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{ISSUE_STATUS_LABELS[iss.status]}</span>
                    {iss.dueTime && (
                      <span className="inline-flex items-center gap-0.5">
                        <IconClock className="h-3 w-3" />
                        {iss.dueTime}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {unscheduledIssues.length > 0 && (
          <div className="rounded-lg border border-border bg-card p-4 space-y-2">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Unscheduled ({unscheduledIssues.length})
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {unscheduledIssues.map((iss) => (
                <button
                  key={iss.id}
                  type="button"
                  onClick={() => onSelectIssue(iss.issueKey)}
                  className="w-full text-left flex items-center justify-between rounded px-2 py-1.5 text-xs hover:bg-secondary/60"
                >
                  <span className="truncate">{iss.title}</span>
                  <span className="font-mono text-[10px] text-muted-foreground ml-2 shrink-0">
                    {iss.issueKey}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  )
}
