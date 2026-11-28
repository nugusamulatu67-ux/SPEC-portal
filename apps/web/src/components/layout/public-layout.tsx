import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { defaultSettings } from '@spec/shared';
import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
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
import { useTheme } from '@/lib/theme';
import { useAuth } from '@/features/auth/auth-provider';
import { useSettings } from '@/features/content/hooks';
import { cn } from '@/lib/utils';

const navigation = [
  { label: 'Home', to: '/' },
  { label: 'About', to: '/about' },
  { label: 'Team', to: '/team' },
  { label: 'Events', to: '/events' },
  { label: 'Projects', to: '/projects' },
  { label: 'Learning', to: '/learn' },
  { label: 'Contact', to: '/contact' },
];

function ThemeButton() {
  const { theme, toggleTheme } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleTheme}
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
    >
      {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}

function AccountMenu() {
  const { user, logout } = useAuth();
  if (!user) {
    return (
      <>
        <Button variant="ghost" asChild className="hidden sm:inline-flex">
          <Link to="/login">Sign in</Link>
        </Button>
        <Button asChild className="hidden sm:inline-flex">
          <Link to="/register">Join SPEC</Link>
        </Button>
      </>
    );
  }
  const home =
    user.role === 'ADMIN' || user.role === 'SUPER_ADMIN'
      ? '/admin'
      : user.role === 'EVENT_ORGANIZER'
        ? '/organizer/events'
        : '/app';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="flex items-center gap-2 rounded-xl p-1 pr-2 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Open account menu"
        >
          <UserAvatar name={user.fullName} src={user.avatarUrl} className="size-9" />
          <ChevronDown className="hidden size-3.5 text-muted-foreground sm:block" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="normal-case tracking-normal">
          <span className="block truncate text-sm font-semibold text-foreground">
            {user.fullName}
          </span>
          <span className="block truncate text-xs font-normal text-muted-foreground">
            {user.email}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to={home}>
            <LayoutDashboard className="size-4" /> Dashboard
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/app/notifications">
            <Bell className="size-4" /> Notifications
          </Link>
        </DropdownMenuItem>
        {(user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') && (
          <DropdownMenuItem asChild>
            <Link to="/admin">
              <ShieldCheck className="size-4" /> Admin portal
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void logout()}>
          <LogOut className="size-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { data: settings = defaultSettings() } = useSettings();
  const { user } = useAuth();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const socialLinks = [
    settings['social.facebook'] && { label: 'Facebook', href: settings['social.facebook'] },
    settings['social.telegram'] && { label: 'Telegram', href: settings['social.telegram'] },
    settings['social.github'] && { label: 'GitHub', href: settings['social.github'] },
    settings['social.linkedin'] && { label: 'LinkedIn', href: settings['social.linkedin'] },
    settings['social.instagram'] && { label: 'Instagram', href: settings['social.instagram'] },
    settings['social.x'] && { label: 'X', href: settings['social.x'] },
    settings['social.youtube'] && { label: 'YouTube', href: settings['social.youtube'] },
  ].filter(Boolean) as { label: string; href: string }[];

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-xl">
        <div className="container-page flex h-[72px] items-center justify-between gap-4">
          <Link
            to="/"
            aria-label="SPEC home"
            className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Logo />
          </Link>
          <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Main navigation">
            {navigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-accent text-foreground'
                      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-1.5">
            <Link
              to="/verify-certificate"
              className="hidden rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground xl:block"
            >
              Verify certificate
            </Link>
            <ThemeButton />
            {user && (
              <Button asChild variant="ghost" size="icon" className="hidden sm:inline-flex">
                <Link to="/app/notifications" aria-label="Notifications">
                  <Bell className="size-4" />
                </Link>
              </Button>
            )}
            <div className="hidden items-center gap-2 sm:flex">
              <AccountMenu />
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={open}
            >
              <Menu className="size-5" />
            </Button>
          </div>
        </div>
      </header>

      {open && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <button
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            aria-label="Close navigation menu"
          />
          <div className="absolute right-0 top-0 flex h-full w-[min(88vw,360px)] flex-col border-l border-border bg-card p-5 shadow-2xl">
            <div className="mb-8 flex items-center justify-between">
              <Logo />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
              >
                <X className="size-5" />
              </Button>
            </div>
            <nav className="space-y-1" aria-label="Mobile navigation">
              {navigation.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'block rounded-xl px-4 py-3 text-sm font-medium',
                      isActive
                        ? 'bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <NavLink
                to="/verify-certificate"
                className="block rounded-xl px-4 py-3 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                Verify certificate
              </NavLink>
            </nav>
            <div className="mt-auto space-y-3 border-t border-border pt-5">
              {user ? (
                <>
                  <div className="flex items-center gap-3 px-2">
                    <UserAvatar name={user.fullName} src={user.avatarUrl} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{user.fullName}</p>
                      <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                    </div>
                  </div>
                  <Button className="w-full" asChild>
                    <Link
                      to={
                        user.role === 'ADMIN' || user.role === 'SUPER_ADMIN'
                          ? '/admin'
                          : user.role === 'EVENT_ORGANIZER'
                            ? '/organizer/events'
                            : '/app'
                      }
                    >
                      Open dashboard <ArrowUpRight className="size-4" />
                    </Link>
                  </Button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" asChild>
                    <Link to="/login">Sign in</Link>
                  </Button>
                  <Button asChild>
                    <Link to="/register">Join SPEC</Link>
                  </Button>
                </div>
              )}
              <div className="flex items-center justify-between px-2">
                <span className="text-sm text-muted-foreground">Appearance</span>
                <ThemeButton />
              </div>
            </div>
          </div>
        </div>
      )}

      <main id="main-content">
        <Outlet />
      </main>

      <footer className="mt-24 border-t border-border bg-card/40">
        <div className="container-page grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Link to="/" className="inline-block rounded-xl">
              <Logo />
            </Link>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted-foreground">
              {settings['about.focus']}
            </p>
            <p className="mt-4 text-xs font-medium text-muted-foreground">
              {settings['site.institution']}
              <br />
              {settings['site.location']}
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold">Explore</h2>
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm text-muted-foreground">
              {navigation.slice(1).map((item) => (
                <Link key={item.to} to={item.to} className="hover:text-foreground">
                  {item.label}
                </Link>
              ))}
              <Link to="/verify-certificate" className="hover:text-foreground">
                Verify certificate
              </Link>
            </div>
          </div>
          <div>
            <h2 className="text-sm font-semibold">Connect</h2>
            <div className="mt-4 space-y-3 text-sm text-muted-foreground">
              {settings['contact.email'] && (
                <a
                  className="flex items-center gap-2 hover:text-foreground"
                  href={`mailto:${settings['contact.email']}`}
                >
                  <Mail className="size-4" />
                  {settings['contact.email']}
                </a>
              )}
              {settings['contact.phone'] && (
                <a
                  className="flex items-center gap-2 hover:text-foreground"
                  href={`tel:${settings['contact.phone']}`}
                >
                  {settings['contact.phone']}
                </a>
              )}
              {socialLinks.length ? (
                socialLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 hover:text-foreground"
                  >
                    {link.label}
                    <ArrowUpRight className="size-3.5" />
                  </a>
                ))
              ) : (
                <p>Club contact details are published here when available.</p>
              )}
            </div>
          </div>
        </div>
        <div className="border-t border-border">
          <div className="container-page flex flex-col gap-3 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {new Date().getFullYear()} SPEC · {settings['site.institution']}. Student-led
              community portal.
            </p>
            <div className="flex gap-5">
              <Link to="/privacy" className="hover:text-foreground">
                Privacy
              </Link>
              <Link to="/terms" className="hover:text-foreground">
                Terms
              </Link>
              <Link to="/accessibility" className="hover:text-foreground">
                Accessibility
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function AuthLayout({ children }: { children: ReactNode }) {
  const { data: settings = defaultSettings() } = useSettings();
  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden border-r border-border bg-card/50 p-12 lg:flex lg:flex-col lg:justify-between">
        <div className="grid-bg absolute inset-0 opacity-40" />
        <div className="absolute -left-24 top-1/3 size-96 rounded-full bg-primary/15 blur-[100px]" />
        <Link to="/" className="relative">
          <Logo />
        </Link>
        <div className="relative max-w-lg">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Learn · Build · Belong
          </p>
          <h2 className="mt-5 font-display text-4xl font-bold leading-tight tracking-tight">
            Engineering starts with a community that builds together.
          </h2>
          <p className="mt-5 leading-relaxed text-muted-foreground">{settings['about.mission']}</p>
        </div>
        <p className="relative text-xs text-muted-foreground">
          {settings['site.institution']}
          <br />
          {settings['site.location']}
        </p>
      </div>
      <div className="flex flex-col">
        <div className="flex items-center justify-between p-5 lg:justify-end">
          <Link to="/" className="lg:hidden">
            <Logo compact />
          </Link>
          <ThemeButton />
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-12 pt-4 sm:px-8">
          <div className="w-full max-w-lg">{children}</div>
        </div>
      </div>
    </div>
  );
}
