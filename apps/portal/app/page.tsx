import Link from "next/link";
import localFont from "next/font/local";
import {
  Grid3x3,
  KeyRound,
  ScrollText,
  Shield,
} from "lucide-react";
import { redirect } from "next/navigation";
import { ZONE_HOME, decidePageAccess, getLiveUser } from "@/lib/page-auth";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "@/components/common/animated-number";
import { AccessHero } from "@/components/ui/access-hero";

// Vendored for the same reason as the fonts in app/layout.tsx.
const displaySerif = localFont({
  src: "./fonts/playfair-display-latin.woff2",
  variable: "--font-slash-display",
  weight: "400 700",
  adjustFontFallback: "Times New Roman",
});

const uiSans = localFont({
  src: "./fonts/inter-latin.woff2",
  variable: "--font-slash-sans",
  weight: "300 600",
});

const STEPS = [
  {
    title: "Sign in once",
    body: "Through Keycloak, the identity provider — one login for every connected app.",
  },
  {
    title: "Land on your tier",
    body: "SuperAdmin, Admin, or Employee — the dashboard that matches your account.",
  },
  {
    title: "See only your grants",
    body: "Roles decide which applications appear. Everything else stays out of reach.",
  },
];

const FEATURES = [
  {
    icon: KeyRound,
    title: "Single sign-on",
    body: "Keycloak holds your credentials. Sign in once, reach every connected app without a second prompt.",
  },
  {
    icon: Shield,
    title: "Role-based access",
    body: "Your account type decides what you manage. Your role decides what you see — two separate questions.",
  },
  {
    icon: Grid3x3,
    title: "Access matrix",
    body: "Every grant between a role and an application lives in one grid. Change it there, and it changes everywhere.",
  },
  {
    icon: ScrollText,
    title: "Audit trail",
    body: "Every create, update, and delete is recorded — who, what, and when. Nothing happens off the record.",
  },
];

const STATS: { value: number; suffix?: string; caption: string }[] = [
  { value: 3, caption: "account tiers — SuperAdmin, Admin, Employee, each seeing only their own tools." },
  { value: 1, caption: "sign-in, shared by every connected app through Keycloak." },
  { value: 0, caption: "passwords stored by this portal — Keycloak holds every credential." },
];

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slash-copper focus-visible:ring-offset-2 focus-visible:ring-offset-slash-obsidian";

export default async function Home() {
  // Route by the live account, not the session token: a disabled or archived
  // account that still holds a cookie gets this signed-out page (not a
  // redirect back into a zone that would only bounce it here again), and
  // someone promoted since sign-in lands in their new zone.
  const user = await getLiveUser();
  if (user && decidePageAccess(user, "ANY").allow) {
    redirect(ZONE_HOME[user.userType]);
  }

  return (
    <div
      className={cn(
        displaySerif.variable,
        uiSans.variable,
        "min-h-screen bg-slash-obsidian text-slash-bone [font-family:var(--font-slash-sans)]"
      )}
    >
      <header className="mx-auto flex max-w-[1216px] items-center justify-between px-6 py-6 md:px-10">
        <span className="text-sm font-medium tracking-tight text-slash-paper">
          IAM Portal
        </span>
        <Link
          href="/sign-in"
          className={cn(
            "rounded-full border border-slash-paper/80 px-5 py-2 text-sm font-medium text-slash-paper transition-colors hover:bg-slash-paper/10",
            focusRing
          )}
        >
          Sign in
        </Link>
      </header>

      <main>
        <AccessHero />

        <section id="how-it-works" className="border-t border-slash-graphite">
          <div className="mx-auto max-w-[1216px] px-6 py-16 md:px-10 md:py-24">
            <span className="font-mono text-xs tracking-[0.2em] text-slash-copper uppercase">
              How it works
            </span>
            <ol className="mt-6 grid gap-8 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex flex-col gap-2">
                  <span className="font-mono text-sm text-slash-fog">
                    0{i + 1}
                  </span>
                  <p className="font-medium text-slash-paper">{step.title}</p>
                  <p className="text-sm leading-relaxed text-slash-fog">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-[1216px] px-6 py-16 md:px-10 md:py-24">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="group rounded-[10px] border border-slash-graphite p-6 transition-all duration-200 hover:-translate-y-1 hover:border-slash-copper/40"
              >
                <feature.icon
                  className="size-5 text-slash-steel transition-colors duration-200 group-hover:text-slash-copper"
                  strokeWidth={1.5}
                />
                <p className="mt-3 font-medium text-slash-paper">{feature.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slash-fog">
                  {feature.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-slash-graphite">
          <div className="mx-auto grid max-w-[1216px] gap-8 px-6 py-16 sm:grid-cols-3 md:px-10 md:py-24">
            {STATS.map((stat) => (
              <div key={stat.caption} className="flex flex-col gap-2">
                <span className="text-4xl font-semibold text-slash-paper [font-family:var(--font-slash-display)]">
                  <AnimatedNumber value={stat.value} durationMs={1200} />
                  {stat.suffix}
                </span>
                <p className="text-sm leading-relaxed text-slash-fog">{stat.caption}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slash-graphite">
        <div className="mx-auto max-w-[1216px] px-6 py-8 text-xs text-slash-fog md:px-10">
          IAM Portal — Identity &amp; Access Management
        </div>
      </footer>
    </div>
  );
}
