import {
  IconBook,
  IconClock,
  IconFileText,
  IconLayoutDashboard,
  IconLayoutKanban,
  IconLayoutSidebarLeftExpand,
  IconLogout,
  IconMenu2,
  IconPlayerPlay,
  IconPlus,
  IconSearch,
  IconUser,
  IconX,
} from '@tabler/icons-react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useAuthContext } from '@/features/auth/hooks/use-auth-context'
import { useLogout } from '@/features/auth/hooks/use-auth'
import { RunningTimerBar } from '@/components/running-timer-bar'
import { CommandPalette } from '@/components/command-palette'
import { ScrollToTop } from '@/components/scroll-to-top'
import { Sidebar } from '@/components/sidebar'
import { useActiveTimer } from '@/features/timesheet/hooks/use-active-timer'
import { NotesSidePanel } from '@/features/notes/components/notes-side-panel'
import { TimesheetSidePanel } from '@/features/timesheet/components/timesheet-side-panel'
import { NotificationManager } from '@/features/tasks/components/notification-manager'
import { NotificationToastContainer } from '@/components/notification-toast'

const mobileNavItems = [
  { to: '/', label: 'Home', icon: IconLayoutDashboard },
  { to: '/issues', label: 'Tasks', icon: IconLayoutKanban },
  { to: '/docs', label: 'Docs', icon: IconFileText },
  { to: '/books', label: 'Books', icon: IconBook },
  { to: '/timesheet', label: 'Time', icon: IconClock },
]

export function MainLayout() {
  const { user } = useAuthContext()
  const logoutMutation = useLogout()
  const navigate = useNavigate()
  const { startTimer, activeTimer, switchMode } = useActiveTimer()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('timenotes_sidebar_collapsed') === 'true'
    } catch {
      return false
    }
  })

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem('timenotes_sidebar_collapsed', String(next))
      } catch {
        // ignore
      }
      return next
    })
  }

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return
      }

      if (e.key === 'b' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        toggleSidebar()
      }

      if (e.code === 'Space') {
        e.preventDefault()
        if (!activeTimer) {
          startTimer(undefined, '')
        }
      }

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        navigate('/notes/new')
      }
    }

    document.addEventListener('keydown', handleGlobalKeyDown)
    return () => document.removeEventListener('keydown', handleGlobalKeyDown)
  }, [navigate, startTimer, activeTimer])

  const handleLogout = () => {
    if (confirm('Are you sure you want to sign out?')) {
      logoutMutation.mutate()
    }
  }

  const triggerCommandPalette = () => {
    const e = new KeyboardEvent('keydown', { key: 'k', metaKey: true })
    document.dispatchEvent(e)
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      <Sidebar collapsed={sidebarCollapsed} onToggleCollapse={toggleSidebar} />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <header className="h-14 border-b border-border bg-card/90 backdrop-blur-sm sticky top-0 z-30">
          <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-4 sm:px-8 gap-4">
            {sidebarCollapsed && (
              <Button
                variant="ghost"
                size="icon"
                className="hidden md:inline-flex h-8 w-8 shrink-0"
                onClick={toggleSidebar}
                title="Expand sidebar (⌘B)"
              >
                <IconLayoutSidebarLeftExpand className="h-4 w-4" />
              </Button>
            )}
            {/* Mobile Brand + Drawer Trigger */}
            <div className="flex md:hidden items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation"
              >
                <IconMenu2 className="h-4 w-4" />
              </Button>
              <div onClick={() => navigate('/')} className="flex items-center gap-2 cursor-pointer">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-foreground text-background text-xs font-bold">
                  T
                </div>
                <span className="text-sm font-semibold tracking-tight text-foreground">
                  TimeNotes
                </span>
              </div>
            </div>

            {/* Desktop Search Trigger */}
            <div className="hidden md:flex items-center flex-1 max-w-sm">
              <button
                type="button"
                onClick={triggerCommandPalette}
                className="flex items-center justify-between w-full h-8 px-3 rounded-md border border-border bg-background/70 hover:bg-secondary/60 text-xs text-muted-foreground transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <IconSearch className="h-3.5 w-3.5" />
                  <span>Search or jump to...</span>
                </span>
                <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-medium bg-secondary text-secondary-foreground rounded border border-border">
                  ⌘K
                </kbd>
              </button>
            </div>

            {/* Right Toolbar */}
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden h-8 w-8"
                onClick={triggerCommandPalette}
                title="Search"
              >
                <IconSearch className="h-4 w-4" />
              </Button>

              {!activeTimer && (
                <Button
                  variant="tertiary"
                  size="sm"
                  className="hidden sm:inline-flex h-8 text-xs"
                  onClick={() => {
                    switchMode('work')
                    startTimer(undefined, '')
                  }}
                >
                  <IconPlayerPlay className="h-3.5 w-3.5" />
                  Start Focus (25m)
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                className="hidden sm:inline-flex h-8 text-xs"
                onClick={() => navigate('/docs')}
              >
                <IconPlus className="h-3.5 w-3.5" />
                Page
              </Button>

              <div className="h-4 w-px bg-border mx-1 hidden sm:block" />

              <div className="flex items-center gap-1.5">
                <div className="hidden sm:flex items-center gap-2 px-2 py-1 rounded-md bg-secondary/60 text-secondary-foreground text-xs font-medium">
                  <IconUser className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="max-w-[120px] truncate">{user?.name}</span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  disabled={logoutMutation.isPending}
                  className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                  title="Sign out"
                >
                  <IconLogout className="h-4 w-4" />
                  <span className="hidden lg:inline ml-1.5">
                    {logoutMutation.isPending ? 'Signing out...' : 'Sign out'}
                  </span>
                </Button>
              </div>
            </div>
          </div>
        </header>

        <RunningTimerBar />

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 pb-24 md:pb-10 min-w-0">
          <div className="animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-card/95 backdrop-blur-md border-t border-border flex items-center justify-around px-2 py-2 pb-5">
        {mobileNavItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              [
                'flex flex-col items-center justify-center gap-1 w-16 py-1.5 rounded-md transition-colors',
                isActive
                  ? 'text-primary font-medium'
                  : 'text-muted-foreground hover:text-foreground',
              ].join(' ')
            }
          >
            <Icon className="h-5 w-5" stroke={1.75} />
            <span className="text-[10px]">{label}</span>
          </NavLink>
        ))}
      </nav>

      <CommandPalette />
      <NotesSidePanel />
      <TimesheetSidePanel />
      <NotificationManager />
      <NotificationToastContainer />
      <ScrollToTop />

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="md:hidden fixed inset-0 z-50 flex bg-black/40 backdrop-blur-xs"
        >
          <div onClick={(e) => e.stopPropagation()} className="relative flex h-full">
            <Sidebar mobile onNavigate={() => setMobileMenuOpen(false)} />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-2.5 right-2.5 h-7 w-7 inline-flex items-center justify-center rounded-md bg-background/80 border border-border"
              aria-label="Close navigation"
            >
              <IconX className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
