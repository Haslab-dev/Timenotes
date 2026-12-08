import { useParams } from 'react-router'
import { TimesheetList } from '../components/timesheet-list'
import { TimeEntryDetailPage } from './time-entry-detail-page'

export function TimesheetPage() {
  const { id } = useParams()

  if (id) {
    return <TimeEntryDetailPage />
  }

  return <TimesheetList />
}
