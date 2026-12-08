import { useMemo } from 'react'
import { useNavigate, useParams } from 'react-router'
import { format } from 'date-fns'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { IconArrowLeft, IconCalendar, IconClock, IconEdit, IconTrash } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useDeleteTimeEntry, useTimeEntry } from '../hooks/use-timesheet'
import { useSpaceProjects } from '@/features/workspace/hooks/use-workspace'
import { LinkedNotes } from '../components/linked-notes'

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

export function TimeEntryDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: entry, isLoading } = useTimeEntry(id || '')
  const { data: projects = [] } = useSpaceProjects()
  const deleteMutation = useDeleteTimeEntry()

  const project = useMemo(
    () => projects.find((p) => p.id === entry?.projectId),
    [projects, entry?.projectId]
  )

  const handleDelete = async () => {
    if (!entry) return
    if (!confirm('Delete this time entry?')) return
    await deleteMutation.mutateAsync(entry.id)
    navigate('/timesheet')
  }

  if (isLoading) {
    return <div className="py-12 text-center text-sm text-muted-foreground">Loading entry…</div>
  }

  if (!entry) {
    return (
      <div className="py-12 text-center space-y-3">
        <div className="text-sm text-muted-foreground">Time entry not found.</div>
        <Button size="sm" variant="outline" onClick={() => navigate('/timesheet')}>
          Back to Timesheet
        </Button>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          size="sm"
          variant="ghost"
          className="h-8 px-2 text-xs"
          onClick={() => navigate('/timesheet')}
        >
          <IconArrowLeft className="h-4 w-4 mr-1" />
          Timesheet
        </Button>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => navigate(`/timesheet/${entry.id}/edit`)}
          >
            <IconEdit className="h-3.5 w-3.5 mr-1" />
            Edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 text-xs text-destructive hover:text-destructive"
            onClick={() => void handleDelete()}
          >
            <IconTrash className="h-3.5 w-3.5 mr-1" />
            Delete
          </Button>
        </div>
      </div>

      {/* Entry Summary Card */}
      <div className="rounded-xl border border-border bg-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="h-3.5 w-3.5 rounded-xs shrink-0"
              style={{ backgroundColor: project?.color || '#334e8c' }}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight truncate">
                  {project?.name || 'Work Session'}
                </h1>
                {project?.projectKey && (
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {project.projectKey}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {format(entry.startTime, 'EEEE, MMM dd, yyyy')}
              </p>
            </div>
          </div>

          <Badge variant="secondary" className="text-sm font-mono px-3 py-1">
            {formatDuration(entry.duration)}
          </Badge>
        </div>

        {/* Responsive Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border-b border-border pb-4">
          <div className="flex items-center justify-between rounded-md bg-secondary/40 px-3 py-2">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <IconClock className="h-3.5 w-3.5" />
              Time Range
            </span>
            <span className="font-mono font-medium">
              {format(entry.startTime, 'HH:mm')} — {format(entry.endTime, 'HH:mm')}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-md bg-secondary/40 px-3 py-2">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <IconCalendar className="h-3.5 w-3.5" />
              Date
            </span>
            <span className="font-mono font-medium">{format(entry.startTime, 'yyyy-MM-dd')}</span>
          </div>

          <div className="flex items-center justify-between rounded-md bg-secondary/40 px-3 py-2">
            <span className="text-muted-foreground">Created</span>
            <span className="font-mono">{format(entry.createdAt, 'MMM dd, yyyy HH:mm')}</span>
          </div>

          <div className="flex items-center justify-between rounded-md bg-secondary/40 px-3 py-2">
            <span className="text-muted-foreground">Updated</span>
            <span className="font-mono">{format(entry.updatedAt, 'MMM dd, yyyy HH:mm')}</span>
          </div>
        </div>

        {/* Description */}
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Work Description
          </div>
          {entry.description ? (
            <div className="prose prose-sm max-w-none dark:prose-invert text-foreground">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{entry.description}</ReactMarkdown>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground italic">No description provided.</p>
          )}
        </div>

        <div className="border-t border-border pt-4">
          <LinkedNotes timeEntryId={entry.id} />
        </div>
      </div>
    </div>
  )
}
