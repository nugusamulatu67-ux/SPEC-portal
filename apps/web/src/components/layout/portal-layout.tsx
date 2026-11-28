import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Award,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  Code2,
  FileCheck2,
  FolderKanban,
  Gauge,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquareText,
  Moon,
  Newspaper,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Swords,
  Trophy,
  UserRound,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/features/auth/auth-provider';
import { useTheme } from '@/lib/theme';
import { apiRequest } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Permission } from '@spec/shared';

interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
  permission?: Permission;
}
interface NavGroup {
  label: string;
  items: NavItem[];
}

const memberGroups: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { label: 'Overview', to: '/app', icon: LayoutDashboard, end: true },
      { label: 'My profile', to: '/app/profile', icon: UserRound },
      { label: 'Notifications', to: '/app/notifications', icon: Bell },
    ],
  },
  {
    label: 'Grow',
    items: [
      { label: 'Learning', to: '/app/learning', icon: BookOpen },
      { label: 'Challenges', to: '/app/challenges', icon: Swords },
      { label: 'Achievements', to: '/app/achievements', icon: Trophy },
      { label: 'Certificates', to: '/app/certificates', icon: Award },
    ],
  },
  {
    label: 'Collaborate',
    items: [
      { label: 'Projects', to: '/app/projects', icon: FolderKanban },
      { label: 'Events', to: '/app/events', icon: CalendarDays },
      { label: 'Community', to: '/app/community', icon: MessageSquareText },
      { label: 'Opportunities', to: '/app/opportunities', icon: BriefcaseBusiness },
      { label: 'Announcements', to: '/app/announcements', icon: Newspaper },
    ],
  },
  { label: 'Account', items: [{ label: 'Settings', to: '/app/settings', icon: Settings }] },
];

const organizerGroups: NavGroup[] = [
  {
    label: 'Event workspace',
    items: [{ label: 'Manage events', to: '/organizer/events', icon: CalendarDays, end: true }],
  },
  {
    label: 'Account',
    items: [
      { label: 'Notifications', to: '/app/notifications', icon: Bell },
      { label: 'Settings', to: '/app/settings', icon: Settings },
    ],
  },
];

const adminGroups: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', to: '/admin', icon: Gauge, end: true },
      {
        label: 'Applications',
        to: '/admin/applications',
        icon: FileCheck2,
        permission: 'membership:review',
      },
      { label: 'Members', to: '/admin/members', icon: UsersRound, permission: 'members:manage' },
    ],
  },
  {
    label: 'Programs',
    items: [
      { label: 'Events', to: '/admin/events', icon: CalendarDays, permission: 'events:manage' },
      {
        label: 'Projects',
        to: '/admin/projects',
        icon: FolderKanban,
        permission: 'projects:manage',
      },
      { label: 'Learning', to: '/admin/learning', icon: BookOpen, permission: 'learning:manage' },
      {
        label: 'Challenges',
        to: '/admin/challenges',
        icon: Code2,
        permission: 'challenges:manage',
      },
      {
        label: 'Opportunities',
        to: '/admin/opportunities',
        icon: BriefcaseBusiness,
        permission: 'opportunities:manage',
      },
    ],
  },
  {
    label: 'Community',
    items: [
      {
        label: 'Moderation',
        to: '/admin/moderation',
        icon: MessageSquareText,
        permission: 'discussions:moderate',
      },
      {
        label: 'Announcements',
        to: '/admin/announcements',
        icon: Newspaper,
        permission: 'announcements:manage',
      },
      {
        label: 'Leadership',
        to: '/admin/leadership',
        icon: Sparkles,
        permission: 'content:manage',
      },
      { label: 'Contact inbox', to: '/admin/contact', icon: Mail, permission: 'contact:manage' },
      {
        label: 'Certificates',
        to: '/admin/certificates',
        icon: Award,
        permission: 'certificates:manage',
      },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Reports', to: '/admin/reports', icon: Gauge, permission: 'reports:view' },
      { label: 'Audit log', to: '/admin/audit', icon: ShieldCheck, permission: 'audit:view' },
      { label: 'Settings', to: '/admin/settings', icon: Settings, permission: 'settings:manage' },
    ],
  },
];

function SidebarNav({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const { hasPermission } = useAuth();
  return (
    <nav className="space-y-7" aria-label="Portal navigation">
      {groups.map((group) => {
        const items = group.items.filter(
          (item) => !item.permission || hasPermission(item.permission),
        );
        if (!items.length) return null;
        return (
          <div key={group.label}>
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground/70">
              {group.label}
            </p>
            <div className="space-y-1">
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary/12 text-primary'
                        : 'text-muted-foreground hover:bg-accent/70 hover:text-foreground',
                    )
                  }
                >
                  <item.icon className="size-[18px]" />
                  {item.label}
                </NavLink>
              ))}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function PortalShell({
  groups,
  portal,
  home,
}: {
  groups: NavGroup[];
  portal: 'member' | 'admin' | 'organizer';
  home: string;
}) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { user, logout, isStaff, isApprovedMember } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { data: notificationData } = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () =>
      apiRequest<{ data: unknown[]; meta: { unreadCount: number } }>('/api/notifications'),
    refetchInterval: 60_000,
  });
  const unread = notificationData?.meta.unreadCount ?? 0;

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#portal-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-border bg-card/60 lg:flex">
        <div className="flex h-[72px] items-center border-b border-border px-5">
          <Link to={home}>
            <Logo />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-6">
          <SidebarNav groups={groups} />
        </div>
        <div className="border-t border-border p-3">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <CircleHelp className="size-4" />
            Help & public site
          </Link>
        </div>
      </aside>

      {open && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Portal navigation"
        >
          <button
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
          />
          <div className="absolute inset-y-0 left-0 flex w-[min(88vw,300px)] flex-col border-r border-border bg-card">
            <div className="flex h-[72px] items-center justify-between border-b border-border px-5">
              <Link to={home}>
                <Logo />
              </Link>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setOpen(false)}
                aria-label="Close navigation"
              >
                <X className="size-5" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-6">
              <SidebarNav groups={groups} onNavigate={() => setOpen(false)} />
            </div>
          </div>
        </div>
      )}

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between gap-4 border-b border-border bg-background/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open portal navigation"
            >
              <Menu className="size-5" />
            </Button>
            <span className="hidden text-sm font-semibold text-muted-foreground sm:block">
              {portal === 'admin'
                ? 'Administration'
                : portal === 'organizer'
                  ? 'Event organizer workspace'
                  : 'Member workspace'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {isStaff && portal !== 'organizer' && (
              <Button variant="ghost" size="sm" asChild className="hidden md:inline-flex">
                <Link to={portal === 'admin' ? '/app' : '/admin'}>
                  {portal === 'admin' ? 'Member view' : 'Admin portal'}
                </Link>
              </Button>
            )}
            {portal === 'organizer' && isApprovedMember && (
              <Button variant="ghost" size="sm" asChild className="hidden md:inline-flex">
                <Link to="/app">Member workspace</Link>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
            <Button variant="ghost" size="icon" asChild className="relative">
              <Link
                to="/app/notifications"
                aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
              >
                <Bell className="size-4" />
                {unread > 0 && (
                  <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-primary ring-2 ring-background" />
                )}
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="ml-1 flex items-center gap-2 rounded-xl p-1 pr-2 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Open account menu"
                >
                  <UserAvatar
                    name={user?.fullName ?? 'Member'}
                    src={user?.avatarUrl}
                    className="size-9"
                  />
                  <ChevronDown className="hidden size-3.5 text-muted-foreground sm:block" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="normal-case tracking-normal">
                  <span className="block truncate text-sm font-semibold">{user?.fullName}</span>
                  <span className="block truncate text-xs font-normal text-muted-foreground">
                    {user?.email}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {isApprovedMember && (
                  <DropdownMenuItem asChild>
                    <Link to="/app/profile">
                      <UserRound className="size-4" />
                      My profile
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild>
                  <Link to="/app/settings">
                    <Settings className="size-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/">
                    <CircleHelp className="size-4" />
                    Public website
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void logout()}>
                  <LogOut className="size-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main
          id="portal-content"
          className="mx-auto w-full max-w-[1500px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function MemberLayout() {
  return <PortalShell groups={memberGroups} portal="member" home="/app" />;
}

export function OrganizerLayout() {
  return <PortalShell groups={organizerGroups} portal="organizer" home="/organizer/events" />;
}

export function AdminLayout() {
  return <PortalShell groups={adminGroups} portal="admin" home="/admin" />;
}
