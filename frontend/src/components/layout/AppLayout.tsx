import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { Bell, LogOut, Menu } from "lucide-react";
import { useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { UnauthorizedError } from "@/api/client";
import { useLogout, useMe } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { TimerPill } from "@/components/productivity/Pomodoro";
import { TimerProvider } from "@/components/productivity/TimerProvider";
import { NotificationsDialog } from "@/components/layout/NotificationsDialog";
import { LoginPage } from "@/pages/LoginPage";

import { NAV_GROUPS } from "./nav";

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="flex flex-col gap-1">
          <div className="px-3 pb-1 text-xs font-medium tracking-wide text-muted-foreground/80 uppercase">
            {group.label}
          </div>
          {group.items.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={onNavigate}
              activeOptions={{ exact: to === "/" }}
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-accent-foreground"
            >
              <Icon className="size-4" />
              {label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

const WIDE_PAGES = new Set(["/applications", "/tasks", "/calendar", "/resumes"]);

function Brand() {
  return <div className="px-3 text-lg font-semibold tracking-tight">LifeOS</div>;
}

export function AppLayout() {
  const me = useMe();
  const logout = useLogout();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  // boards use the whole screen width
  const pathname = useRouterState({ select: (st) => st.location.pathname });
  const wide = WIDE_PAGES.has(pathname);

  if (me.isPending) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <Skeleton className="h-8 w-40" />
      </div>
    );
  }
  if (me.error instanceof UnauthorizedError) return <LoginPage />;
  if (me.isError) {
    return (
      <div className="flex min-h-svh items-center justify-center p-4 text-muted-foreground">
        The API is unreachable. Check that the api container is running.
      </div>
    );
  }

  const user = me.data;
  const initials = (user.name ?? user.email).slice(0, 2).toUpperCase();

  return (
    <TimerProvider>
      <div className="flex min-h-svh bg-background">
        <aside className="hidden w-60 shrink-0 flex-col gap-6 border-r border-sidebar-border bg-sidebar p-4 md:flex">
          <Brand />
          <NavLinks />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center gap-2 border-b px-4 pt-[env(safe-area-inset-top)]">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden" aria-label="Menu">
                  <Menu />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-64 gap-6 p-4 pt-[calc(1rem+env(safe-area-inset-top))]"
              >
                <SheetTitle asChild>
                  <div>
                    <Brand />
                  </div>
                </SheetTitle>
                <NavLinks onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>

            <div className="ml-auto flex items-center gap-1">
              <TimerPill />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="rounded-full" aria-label="Account">
                    <Avatar className="size-8">
                      {user.picture_url && <AvatarImage src={user.picture_url} alt="" />}
                      <AvatarFallback>{initials}</AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel className="font-normal">
                    <div className="font-medium">{user.name ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">{user.email}</div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setNotifOpen(true)}>
                    <Bell /> Notifications
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => logout.mutate()}>
                    <LogOut /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          <main
            className={cn(
              "mx-auto w-full flex-1 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:p-8",
              !wide && "max-w-6xl",
            )}
          >
            <Outlet />
          </main>
        </div>
      </div>
      <NotificationsDialog open={notifOpen} onOpenChange={setNotifOpen} />
    </TimerProvider>
  );
}
