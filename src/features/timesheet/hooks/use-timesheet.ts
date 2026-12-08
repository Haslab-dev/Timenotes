import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { timesheetRepository } from '../api/timesheet-repository'
import { useAuthContext } from '@/features/auth/hooks/use-auth-context'
import type { CreateTimeEntryRequest, UpdateTimeEntryRequest, TimeRange } from '@/lib/types'

export function useTimeEntries() {
  const { user } = useAuthContext()
  return useQuery({
    queryKey: ['timeEntries', user?.id],
    queryFn: () => timesheetRepository.getTimeEntries(),
    enabled: !!user,
  })
}

export function useTimeEntry(id: string) {
  const { user } = useAuthContext()
  return useQuery({
    queryKey: ['timeEntries', id, user?.id],
    queryFn: () => timesheetRepository.getTimeEntry(id),
    enabled: !!id && !!user,
  })
}

export function useTimeEntriesByProject(projectId: string) {
  const { user } = useAuthContext()
  return useQuery({
    queryKey: ['timeEntries', 'project', projectId, user?.id],
    queryFn: () => timesheetRepository.getTimeEntriesByProject(projectId),
    enabled: !!projectId && !!user,
  })
}

export function useTimeEntriesByDateRange(range: TimeRange) {
  const { user } = useAuthContext()
  return useQuery({
    queryKey: [
      'timeEntries',
      'dateRange',
      range.start.toISOString(),
      range.end.toISOString(),
      user?.id,
    ],
    queryFn: () => timesheetRepository.getTimeEntriesByDateRange(range),
    enabled: !!user,
  })
}

export function useCreateTimeEntry() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: CreateTimeEntryRequest) => timesheetRepository.createTimeEntry(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timeEntries'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['workspace', 'worklogs'] })
    },
  })
}

export function useUpdateTimeEntry() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateTimeEntryRequest }) =>
      timesheetRepository.updateTimeEntry(id, data),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['timeEntries'] })
      queryClient.invalidateQueries({ queryKey: ['timeEntries', id] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['workspace', 'worklogs'] })
    },
  })
}

export function useDeleteTimeEntry() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => timesheetRepository.deleteTimeEntry(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timeEntries'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['workspace', 'worklogs'] })
    },
  })
}
