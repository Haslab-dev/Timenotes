import { d1Api } from '@/lib/api/d1-client'
import type {
  CreateTimeEntryRequest,
  TimeEntry,
  TimeRange,
  UpdateTimeEntryRequest,
} from '@/lib/types'

interface RawWorklog {
  id: string
  user_id: string
  project_id: string
  description: string | null
  start_time: string
  end_time: string
  duration: number
  created_at: string
  updated_at: string
}

function mapWorklog(row: RawWorklog): TimeEntry {
  return {
    id: row.id,
    userId: row.user_id,
    projectId: row.project_id,
    description: row.description || undefined,
    startTime: new Date(row.start_time),
    endTime: new Date(row.end_time),
    duration: Number(row.duration) || 0,
    tags: [],
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}

class D1TimesheetRepository {
  async getTimeEntries(): Promise<TimeEntry[]> {
    const res = await d1Api.get<{ worklogs: RawWorklog[] }>('/worklogs')
    return res.worklogs.map(mapWorklog)
  }

  async getTimeEntry(id: string): Promise<TimeEntry | null> {
    try {
      const res = await d1Api.get<{ worklog: RawWorklog }>(`/worklogs/${id}`)
      return res.worklog ? mapWorklog(res.worklog) : null
    } catch {
      return null
    }
  }

  async getTimeEntriesByProject(projectId: string): Promise<TimeEntry[]> {
    const res = await d1Api.get<{ worklogs: RawWorklog[] }>(
      `/worklogs?projectId=${encodeURIComponent(projectId)}`
    )
    return res.worklogs.map(mapWorklog)
  }

  async getTimeEntriesByDateRange(range: TimeRange): Promise<TimeEntry[]> {
    const all = await this.getTimeEntries()
    return all.filter((e) => e.startTime >= range.start && e.startTime <= range.end)
  }

  async createTimeEntry(data: CreateTimeEntryRequest): Promise<TimeEntry> {
    const duration = Math.max(
      1,
      Math.round((data.endTime.getTime() - data.startTime.getTime()) / 60_000)
    )
    const res = await d1Api.post<{ worklog: RawWorklog }>('/worklogs', {
      projectId: data.projectId,
      description: data.description,
      startTime: data.startTime.toISOString(),
      endTime: data.endTime.toISOString(),
      duration,
    })
    return mapWorklog(res.worklog)
  }

  async updateTimeEntry(id: string, data: UpdateTimeEntryRequest): Promise<TimeEntry> {
    const duration =
      data.startTime && data.endTime
        ? Math.max(1, Math.round((data.endTime.getTime() - data.startTime.getTime()) / 60_000))
        : undefined
    const res = await d1Api.patch<{ worklog: RawWorklog }>(`/worklogs/${id}`, {
      projectId: data.projectId,
      description: data.description,
      startTime: data.startTime?.toISOString(),
      endTime: data.endTime?.toISOString(),
      duration,
    })
    return mapWorklog(res.worklog)
  }

  async deleteTimeEntry(id: string): Promise<void> {
    await d1Api.delete(`/worklogs/${id}`)
  }

  async getAllTags(): Promise<string[]> {
    return []
  }
}

export const timesheetRepository = new D1TimesheetRepository()
