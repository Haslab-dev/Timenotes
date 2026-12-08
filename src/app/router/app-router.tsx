import { Suspense } from 'react'
import { Navigate, RouterProvider, createBrowserRouter } from 'react-router'

import { MainLayout } from '@/app/layouts/main-layout'
import { NotFoundPage } from '@/components/not-found-page'
import { UnifiedOverviewPage } from '@/features/dashboard/routes/unified-overview-page'
import { SpacesManagementPage } from '@/features/projects/routes/spaces-management-page'
import { ProjectDetailPage } from '@/features/projects/routes/project-detail-page'
import { NotesPage } from '@/features/notes/routes/notes-page'
import { EditNotePage } from '@/features/notes/routes/edit-note-page'
import { NewNotePage } from '@/features/notes/routes/new-note-page'
import { PublicNotePage } from '@/features/notes/routes/public-note-page'
import { BooksLibraryPage } from '@/features/books/routes/books-library-page'
import { BookEReaderPage } from '@/features/books/routes/book-ereader-page'
import { PublicBookPage } from '@/features/books/routes/public-book-page'
import { TimesheetPage } from '@/features/timesheet/routes/timesheet-page'
import { EditTimeEntryPage } from '@/features/timesheet/routes/edit-time-entry-page'
import { NewTimeEntryPage } from '@/features/timesheet/routes/new-time-entry-page'
import { AuthPage } from '@/features/auth/routes/auth-page'
import { ProtectedRoute } from '@/features/auth/components/protected-route'
import { DocumentsWorkspacePage } from '@/features/documents/routes/documents-workspace-page'
import { IssuesPage } from '@/features/issues/routes/issues-page'
import { McpSettingsPage } from '@/features/mcp-settings/routes/mcp-settings-page'
import { PasswordManagerPage } from '@/features/passwords/routes/password-manager-page'

const router = createBrowserRouter([
  {
    path: '/auth',
    element: <AuthPage />,
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <MainLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <UnifiedOverviewPage /> },
      { path: 'projects', element: <SpacesManagementPage /> },
      { path: 'projects/:id', element: <ProjectDetailPage /> },
      { path: 'timesheet', element: <TimesheetPage /> },
      { path: 'timesheet/:id', element: <TimesheetPage /> },
      { path: 'timesheet/new', element: <NewTimeEntryPage /> },
      { path: 'timesheet/:id/edit', element: <EditTimeEntryPage /> },
      { path: 'notes', element: <NotesPage /> },
      { path: 'notes/:id', element: <NotesPage /> },
      { path: 'notes/new', element: <NewNotePage /> },
      { path: 'notes/:id/edit', element: <EditNotePage /> },
      { path: 'tasks', element: <Navigate to="/issues" replace /> },
      { path: 'books', element: <BooksLibraryPage /> },
      { path: 'books/:id', element: <BookEReaderPage /> },
      { path: 'docs', element: <DocumentsWorkspacePage /> },
      { path: 'docs/:id', element: <DocumentsWorkspacePage /> },
      { path: 'issues', element: <IssuesPage /> },
      { path: 'passwords', element: <PasswordManagerPage /> },
      { path: 'settings/mcp', element: <McpSettingsPage /> },
      { path: 'vault', element: <Navigate to="/docs" replace /> },
      { path: 'vault/:id', element: <Navigate to="/docs" replace /> },
    ],
  },
  { path: '/shared/notes/:id', element: <PublicNotePage /> },
  { path: '/shared/books/:id', element: <PublicBookPage /> },
  { path: '*', element: <NotFoundPage /> },
])

export function AppRouter() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading view…</div>}>
      <RouterProvider router={router} />
    </Suspense>
  )
}
