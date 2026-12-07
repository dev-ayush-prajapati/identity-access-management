import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Grid3x3,
  KeyRound,
  ScrollText,
  ShieldCheck,
  User,
  UserCog,
  Users,
} from "lucide-react";
import { ZONE_HOME, decidePageAccess, getLiveUser } from "@/lib/page-auth";
import { buttonVariants } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { AccessHero } from "@/components/ui/access-hero";
import { AnimatedNumber } from "@/components/common/animated-number";
import { Reveal } from "@/components/common/reveal";
import { FeaturesSection } from "@/components/landing/features-section";
import { IconTile } from "@/components/landing/icon-tile";

const STEPS = [
  {
    title: "Sign in via Keycloak",
    body: "Enter your credentials once on the Keycloak login page.",
  },
  {
    title: "Land on your tier",
    body: "SuperAdmins, Admins and Employees each get their own dashboard.",
  },
  {
    title: "See only your grants",
    body: "Your role decides which applications appear.",
  },
];

const FEATURES = [
  {
    icon: KeyRound,
    title: "Single sign-on",
    body: "Sign in once and open every connected app without another prompt.",
  },
  {
    icon: Users,
    title: "Role-based access",
    body: "Your account type sets what you can manage. Your role sets which apps you can open.",
  },
  {
    icon: Grid3x3,
    title: "Access matrix",
    body: "Grant each role its applications in one grid. Changes apply on the next request.",
  },
  {
    icon: ScrollText,
    title: "Audit trail",
    body: "Every create, update and delete is recorded with who made it and when.",
  },
];

const STATS: { value: number; caption: string }[] = [
  { value: 3, caption: "account tiers: SuperAdmin, Admin and Employee, each with its own tools." },
  { value: 1, caption: "sign-in, shared by every connected app through Keycloak." },
  { value: 0, caption: "passwords stored by this portal. Keycloak holds every credential." },
];

const CAPABILITIES = [
  "Single sign-on", "Role-based access", "Access matrix", "TOTP for admins", "Audit log export",
  "Command palette", "Per-request checks", "Keycloak realm sync", "Demo data seeding", "Light and dark themes",
];

const TIERS = [
  {
    icon: ShieldCheck,
    name: "SuperAdmin",
    tag: "Owns the portal",
    points: [
      "Creates and removes Admins",
      "Registers applications in the catalog",
      "Reads the full audit log",
    ],
  },
  {
    icon: UserCog,
    name: "Admin",
    tag: "Manages day-to-day access",
    points: [
      "Creates roles and edits the access matrix",
      "Adds, disables and resets Employees",
      "Exports the audit log as CSV",
    ],
  },
  {
    icon: User,
    name: "Employee",
    tag: "Uses the applications",
    points: [
      "Sees a tile for each application their role grants",
      "Edits their own profile",
      "Can add an authenticator app if they want one",
    ],
  },
];

const AUDIT_ROWS = [
  { time: "09:41", user: "Priya Nair", action: "ROLE_UPDATED", detail: "Finance granted Finance App" },
  { time: "09:38", user: "Rohan Mehta", action: "USER_CREATED", detail: "Employee, role HR" },
  { time: "09:12", user: "Priya Nair", action: "APPLICATION_CREATED", detail: "Payroll added to the catalog" },
  { time: "08:57", user: "Anil Kapoor", action: "PASSWORD_RESET", detail: "Temporary password issued" },
];

const FAQ = [
  {
    q: "Where are passwords stored?",
    a: "In Keycloak only. The portal keeps a user row in PostgreSQL for roles and the audit trail, and never receives a password.",
  },
  {
    q: "What happens when an Admin removes someone's access?",
    a: "The next request to that application is refused. The person stays signed in to Keycloak, so their other applications keep working.",
  },
  {
    q: "How do two apps share one sign-in?",
    a: "Both apps are clients of the same Keycloak realm, so a session created for one is valid for the other.",
  },
  {
    q: "Is there more than one organization?",
    a: "No. There is one realm, one role list and one application catalog.",
  },
];

const SECTION = "py-10 md:py-14";
const CONTAINER = "mx-auto w-full max-w-screen-2xl px-6 md:px-10 lg:px-16";
const CARD = "rounded-xl border bg-card p-6";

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
    <div className="min-h-screen bg-background text-foreground">
      <header className={`${CONTAINER} flex items-center justify-between py-3`}>
        <span className="font-semibold">IAM Portal</span>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/sign-in" className={buttonVariants({ variant: "outline", size: "lg" })}>
            Sign in
          </Link>
        </div>
      </header>

      <main>
        <AccessHero />

        <section id="how-it-works" className={SECTION}>
          <div className={CONTAINER}>
            <h2 className="mb-8 text-3xl font-semibold tracking-tight">How it works</h2>
            <ol className="grid gap-6 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className={CARD}>
                  <span className="mb-4 flex size-10 items-center justify-center rounded-lg bg-muted text-sm font-semibold">
                    {i + 1}
                  </span>
                  <h3 className="mb-2 text-lg font-semibold">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className={SECTION}>
          <div className={CONTAINER}>
            <h2 className="mb-8 text-3xl font-semibold tracking-tight">What the portal does</h2>
            <div className="grid gap-6 sm:grid-cols-2">
              {FEATURES.map((feature) => (
                <div key={feature.title} className={CARD}>
                  <div className="mb-4">
                    <IconTile icon={feature.icon} />
                  </div>
                  <h3 className="mb-2 text-lg font-semibold">{feature.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={SECTION}>
          <div className={CONTAINER}>
            <Reveal>
              <FeaturesSection />
            </Reveal>
          </div>
        </section>

        <section className={SECTION}>
          <div className={`${CONTAINER} grid gap-6 sm:grid-cols-3`}>
            {STATS.map((stat) => (
              <Reveal key={stat.caption} className={CARD}>
                <span className="text-4xl font-semibold">
                  <AnimatedNumber value={stat.value} durationMs={1200} />
                </span>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{stat.caption}</p>
              </Reveal>
            ))}
          </div>
        </section>
        <section className={SECTION}>
          <div className={CONTAINER}>
            <h2 className="mb-4 text-3xl font-semibold tracking-tight">Account tiers</h2>
            <p className="mb-6 max-w-prose text-base leading-relaxed text-muted-foreground">
              SuperAdmins and Admins sign in with a TOTP authenticator app.
            </p>
            <div className="grid gap-6 md:grid-cols-3">
              {TIERS.map((tier) => (
                <div key={tier.name} className={CARD}>
                  <div className="mb-4">
                    <IconTile icon={tier.icon} />
                  </div>
                  <h3 className="mb-2 text-lg font-semibold">{tier.name}</h3>
                  <p className="mb-4 text-sm text-muted-foreground">{tier.tag}</p>
                  <ul className="flex flex-col gap-2 text-sm leading-relaxed">
                    {tier.points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={SECTION}>
          <div className={CONTAINER}>
            <h2 className="mb-4 text-3xl font-semibold tracking-tight">Every change has a record</h2>
            <p className="mb-6 max-w-prose text-base leading-relaxed text-muted-foreground">
              Each entry is saved in the same transaction as the change it describes.
            </p>
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full min-w-xl text-left font-mono text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-6 py-3 font-medium">Time</th>
                    <th scope="col" className="px-6 py-3 font-medium">User</th>
                    <th scope="col" className="px-6 py-3 font-medium">Action</th>
                    <th scope="col" className="px-6 py-3 font-medium">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {AUDIT_ROWS.map((row) => (
                    <tr key={row.time} className="border-t">
                      <td className="px-6 py-3 text-muted-foreground">{row.time}</td>
                      <td className="px-6 py-3">{row.user}</td>
                      <td className="px-6 py-3">{row.action}</td>
                      <td className="px-6 py-3 text-muted-foreground">{row.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="marquee overflow-hidden py-6" aria-label="Capabilities">
          <div className="marquee-track flex w-max gap-10 whitespace-nowrap">
            {[...CAPABILITIES, ...CAPABILITIES].map((item, i) => (
              <span key={i} className="text-sm text-muted-foreground">
                {item}
              </span>
            ))}
          </div>
        </section>
        <section className={SECTION}>
          <div className={CONTAINER}>
            <h2 className="mb-8 text-3xl font-semibold tracking-tight">Questions</h2>
            <div className="divide-y border-y">
              {FAQ.map((item) => (
                <details key={item.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span className="text-muted-foreground group-open:hidden" aria-hidden>+</span>
                    <span className="hidden text-muted-foreground group-open:inline" aria-hidden>-</span>
                  </summary>
                  <p className="mt-3 max-w-prose text-base leading-relaxed text-muted-foreground">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={SECTION}>
          <div className={`${CONTAINER} text-center`}>
            <h2 className="mb-4 text-3xl font-semibold tracking-tight">Ready to sign in?</h2>
            <p className="mx-auto mb-6 max-w-prose text-base leading-relaxed text-muted-foreground">
              You will be redirected to Keycloak to log in.
            </p>
            <Link href="/sign-in" className={buttonVariants({ size: "lg" })}>
              Sign in
            </Link>
          </div>
        </section>
      </main>

      <footer className={`${CONTAINER} py-6 text-sm text-muted-foreground`}>
        IAM Portal. Identity and access management for one organization.
      </footer>
    </div>
  );
}
