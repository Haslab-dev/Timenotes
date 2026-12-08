import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useSpaceProjects } from '@/features/workspace/hooks/use-workspace'
import { useActiveTimer, useTimerTicker } from '@/features/timesheet/hooks/use-active-timer'
import { useCreateTimeEntry } from '@/features/timesheet/hooks/use-timesheet'
import {
  IconPlayerPause,
  IconPlayerPlay,
  IconPlayerStopFilled,
  IconPlus,
  IconX,
} from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

export function RunningTimerBar() {
  const { activeTimer, stopTimer, updateTimer, pauseTimer, resumeTimer, switchMode } =
    useActiveTimer()
  const { totalWorkSeconds, remainingSeconds } = useTimerTicker()
  const { data: projects = [] } = useSpaceProjects()
  const createTimeEntryMutation = useCreateTimeEntry()
  const navigate = useNavigate()

  const [description, setDescription] = useState('')

  useEffect(() => {
    if (activeTimer) {
      setDescription(activeTimer.description || '')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTimer?.description])

  if (!activeTimer) return null

  const displaySeconds = remainingSeconds ?? totalWorkSeconds

  const formatTime = (totalSeconds: number) => {
    const hours = Math.floor(totalSeconds / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
  }

  const handleStop = () => {
    const timer = stopTimer()
    if (timer && timer.projectId) {
      createTimeEntryMutation.mutate({
        id: timer.id,
        projectId: timer.projectId,
        description,
        startTime: timer.startTime,
        endTime: new Date(),
        tags: [],
      })
    }
  }

  const handleCancel = () => {
    if (window.confirm('Are you sure you want to discard this timer?')) {
      stopTimer()
    }
  }

  return (
    <div className="sticky top-14 left-0 right-0 z-20 bg-tertiary/80 backdrop-blur-sm text-tertiary-foreground border-b border-border">
      <div className="mx-auto flex flex-wrap max-w-6xl items-center justify-between px-4 sm:px-8 py-2 gap-3">
        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-[200px] overflow-hidden">
          <div className="hidden sm:flex items-center gap-1 rounded-md bg-background/60 p-0.5 text-[11px] shrink-0">
            {(
              [
                ['work', 'Focus 25m'],
                ['shortBreak', 'Break 5m'],
                ['longBreak', 'Long 15m'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => switchMode(mode)}
                className={[
                  'px-2 py-0.5 rounded font-medium',
                  activeTimer.mode === mode
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>

          <Select
            value={activeTimer.projectId || undefined}
            onValueChange={(projectId) => updateTimer({ projectId })}
          >
            <SelectTrigger className="w-[130px] sm:w-[180px] h-8 text-xs bg-card border-border text-foreground shrink-0">
              <SelectValue placeholder="Select Project" />
            </SelectTrigger>
            <SelectContent>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  <div className="flex items-center gap-2">
                    <div
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: project.color }}
                    />
                    <span className="truncate">{project.name}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            className="h-8 bg-card/70 border-border text-xs hidden md:block flex-1 text-foreground placeholder:text-muted-foreground"
            placeholder="What are you working on?"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value)
              updateTimer({ description: e.target.value })
            }}
          />
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="text-sm sm:text-base font-mono font-semibold text-foreground tabular-nums">
            {formatTime(displaySeconds)}
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 bg-card"
              onClick={() => (activeTimer.isPaused ? resumeTimer() : pauseTimer())}
              title={activeTimer.isPaused ? 'Resume' : 'Pause'}
            >
              {activeTimer.isPaused ? (
                <IconPlayerPlay className="h-3.5 w-3.5" />
              ) : (
                <IconPlayerPause className="h-3.5 w-3.5" />
              )}
            </Button>

            <Button
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs bg-card"
              onClick={() => navigate('/docs')}
              title="Open Knowledge Docs"
            >
              <IconPlus className="h-3.5 w-3.5 sm:mr-1" />
              <span className="hidden sm:inline">Doc</span>
            </Button>

            <Button
              variant="default"
              size="sm"
              className="h-8 px-3 text-xs"
              onClick={handleStop}
              disabled={!activeTimer.projectId}
            >
              <IconPlayerStopFilled className="h-3.5 w-3.5 sm:mr-1" />
              <span className="hidden sm:inline">Finish</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
              onClick={handleCancel}
              title="Discard timer"
            >
              <IconX className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
