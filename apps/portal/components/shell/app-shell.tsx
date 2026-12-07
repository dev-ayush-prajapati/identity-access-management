import Link from "next/link";
import { ShieldCheck, UserRound } from "lucide-react";
import { getLiveUser } from "@/lib/page-auth";
import { Badge } from "@/components/ui/badge";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarNav } from "@/components/shell/sidebar-nav";
import { CommandPalette } from "@/components/shell/command-palette";
import type { NavItem } from "@/components/shell/nav-items";
import type { UserType } from "@/lib/generated/prisma";

const USER_TYPE_LABEL: Record<UserType, string> = {
  SUPERADMIN: "Super Admin",
  ADMIN: "Admin",
  EMPLOYEE: "Employee",
};

interface AppShellProps {
  zoneLabel: string;
  nav: NavItem[];
  children: React.ReactNode;
}

// Frame for the management zones: persistent section nav on the left, account
// controls top-right, page content in the middle. Each page renders its own
// PageHeader — the shell can't derive the current page's title itself, since
// it's a Server Component with no access to the pathname.
//
// Below `md` the sidebar becomes a horizontally scrollable strip above the
// content instead of a drawer, so there's no client-side open/close state to
// manage and nothing new to install.
export async function AppShell({ zoneLabel, nav, children }: AppShellProps) {
  // Live, so the header shows the current name and account type rather than
  // whatever the session token captured at sign-in. Cached per request — the
  // page's own guard reuses this same lookup.
  const user = await getLiveUser();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="border-b bg-sidebar md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:self-start md:overflow-y-auto md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-2 px-4 py-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <ShieldCheck className="size-4" strokeWidth={1.75} aria-hidden />
            </span>
            IAM Portal
          </Link>
          <Badge variant="secondary">{zoneLabel}</Badge>
        </div>

        <SidebarNav items={nav} />

        <div className="hidden border-t p-3 md:mt-auto md:block">
          <Link
            href="/profile"
            className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground"
          >
            <UserRound className="size-4 shrink-0" />
            Profile
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky so the palette trigger and account controls stay reachable down a long audit log. */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b bg-background px-6 py-3">
          <div className="min-w-0">
            {user && (
              <p className="truncate text-sm">
                <span className="font-medium">{user.name}</span>
                <span className="text-muted-foreground">
                  {" · "}
                  {USER_TYPE_LABEL[user.userType]}
                </span>
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {/* Renders its own trigger — the open state belongs to the client
                palette, not to this Server Component. */}
            <CommandPalette nav={nav} />
            <Link
              href="/profile"
              className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground md:hidden"
            >
              Profile
            </Link>
            <ThemeToggle />
            <SignOutForm />
          </div>
        </header>

        {/* Fills the space beside the sidebar, no centered max-width column —
            the tables, matrix, and charts use the room, and wide screens don't
            get empty bands down both sides. */}
        <main className="w-full min-w-0 flex-1 p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}
