import {
  Activity,
  BarChart3,
  Bell,
  Calculator,
  Command,
  LayoutGrid,
  Lock,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAppConfig } from '../../app/useAppConfig';
import { useAuth } from '../../app/useAuth';
import { useTheme } from '../../app/useTheme';
import { fetchNotifications } from '../../lib/api';
import { getInitials } from '../../lib/format';
import { BrandMark } from './BrandMark';

interface SidebarGroupLink {
  id: string;
  name: string;
}

interface AppShellProps {
  children: ReactNode;
  groups?: SidebarGroupLink[];
  unreadCount?: number;
  onOpenQuickAdd?: () => void;
}

export function AppShell({ children, groups = [], unreadCount, onOpenQuickAdd }: AppShellProps) {
  const { user, logout } = useAuth();
  const { isDemoRestricted, openUpgradeModal } = useAppConfig();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fetchedUnread, setFetchedUnread] = useState<number>(0);

  useEffect(() => {
    if (unreadCount !== undefined || !user) return;
    let active = true;
    fetchNotifications()
      .then((res) => {
        if (active) setFetchedUnread(res.unreadCount);
      })
      .catch(() => {
        // ignore transient errors in sidebar badge
      });
    return () => {
      active = false;
    };
  }, [unreadCount, user]);

  const badgeCount = unreadCount ?? fetchedUnread;

  useEffect(() => {
    if (!onOpenQuickAdd) return;
    const handleKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenQuickAdd();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onOpenQuickAdd]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
      isActive ? 'bg-canvas font-medium text-ink' : 'text-muted hover:bg-canvas/70 hover:text-ink'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b border-border px-4">
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ink"
        >
          <BrandMark />
          <span>SplitEasy</span>
        </Link>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            className="cursor-pointer rounded-md p-1.5 text-muted transition-colors hover:bg-canvas hover:text-ink"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-muted hover:text-ink lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        {onOpenQuickAdd && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenQuickAdd();
            }}
            className="mb-4 flex h-9 w-full cursor-pointer items-center justify-between rounded-md border border-border bg-canvas px-2.5 text-xs text-muted transition-colors hover:border-ink/40 hover:text-ink"
          >
            <span>Quick add expense...</span>
            <span className="inline-flex items-center gap-0.5 rounded border border-border bg-surface px-1 py-0.5 font-mono text-[10px] text-muted">
              <Command className="h-2.5 w-2.5" />K
            </span>
          </button>
        )}

        <nav className="space-y-0.5">
          <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <span className="flex items-center gap-2.5">
              <LayoutGrid className="h-4 w-4" />
              <span>Overview</span>
            </span>
          </NavLink>
          <NavLink to="/groups" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <span className="flex items-center gap-2.5">
              <Users className="h-4 w-4" />
              <span>Groups</span>
            </span>
          </NavLink>
          <NavLink to="/friends" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <span className="flex items-center gap-2.5">
              <UserRound className="h-4 w-4" />
              <span>Friends</span>
            </span>
          </NavLink>
          <NavLink to="/analytics" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <span className="flex items-center gap-2.5">
              <BarChart3 className="h-4 w-4" />
              <span>Analytics</span>
            </span>
          </NavLink>
          <NavLink to="/activity" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <span className="flex items-center gap-2.5">
              <Activity className="h-4 w-4" />
              <span>Activity</span>
            </span>
          </NavLink>
          <NavLink
            to="/notifications"
            className={navLinkClass}
            onClick={() => setMobileOpen(false)}
          >
            <span className="flex items-center gap-2.5">
              <Bell className="h-4 w-4" />
              <span>Notifications</span>
            </span>
            {badgeCount > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-fg tabular-nums">
                {badgeCount > 99 ? '99+' : badgeCount}
              </span>
            )}
          </NavLink>
          <NavLink to="/calculator" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <span className="flex items-center gap-2.5">
              <Calculator className="h-4 w-4" />
              <span>Split sandbox</span>
            </span>
          </NavLink>
          <NavLink to="/settings" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <span className="flex items-center gap-2.5">
              <Settings className="h-4 w-4" />
              <span>Settings</span>
            </span>
          </NavLink>
        </nav>

        {groups.length > 0 && (
          <div className="mt-6">
            <p className="px-2.5 text-[11px] font-medium uppercase tracking-wider text-muted">
              Your groups
            </p>
            <div className="mt-2 space-y-0.5">
              {groups.slice(0, 6).map((group) => (
                <NavLink
                  key={group.id}
                  to={`/groups/${group.id}`}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `block truncate rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                      isActive
                        ? 'bg-canvas font-medium text-ink'
                        : 'text-muted hover:bg-canvas/70 hover:text-ink'
                    }`
                  }
                >
                  {group.name}
                </NavLink>
              ))}
            </div>
          </div>
        )}
      </div>

      {user && (
        <div className="border-t border-border p-3">
          <div className="flex items-center gap-2.5 px-1 py-1">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-canvas text-xs font-medium text-ink">
              {getInitials(user.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-ink">{user.name}</p>
              <p className="truncate text-[11px] text-muted">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-muted transition-colors hover:bg-canvas hover:text-ink"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink lg:flex">
      <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:w-60 lg:shrink-0 lg:border-r lg:border-border lg:bg-surface">
        {sidebarContent}
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-surface px-4 lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-1.5 text-ink hover:bg-canvas"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <BrandMark />
            <span>SplitEasy</span>
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/notifications"
            className="relative rounded-md p-1.5 text-muted hover:text-ink"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {badgeCount > 0 && (
              <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-negative" />
            )}
          </Link>
          {onOpenQuickAdd && (
            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="rounded-md border border-border bg-canvas px-2.5 py-1 text-xs font-medium text-ink"
            >
              Quick add
            </button>
          )}
        </div>
      </header>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-ink/25 lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside className="h-full w-64 border-r border-border bg-surface">{sidebarContent}</aside>
        </div>
      )}

      <main className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
        {isDemoRestricted && (
          <div className="mx-auto mb-6 flex max-w-5xl flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface px-4 py-2.5 text-xs">
            <span className="flex items-center gap-2 text-muted">
              <Lock className="h-3.5 w-3.5 shrink-0 text-ink" />
              <span>
                <strong className="font-medium text-ink">Demo preview</strong> · Exports, public
                links, recurring bills, and limits are restricted.
              </span>
            </span>
            <button
              type="button"
              onClick={() => openUpgradeModal('Unlock full production access')}
              className="cursor-pointer font-medium text-ink underline underline-offset-2"
            >
              Contact for full version
            </button>
          </div>
        )}
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
