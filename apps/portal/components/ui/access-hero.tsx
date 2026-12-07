"use client";

import Link from "next/link";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  Check,
  Grid3x3,
  KeyRound,
  Lock,
  ScrollText,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Landing hero. The right side is the system itself: five layers a sign-in
 * passes through, stacked as plates. Hover (or tap) opens the stack. The switch
 * under it is the product's strongest moment: take an Employee's access to the
 * Finance App away and the upper plates go dark in a wave, while the lower ones
 * (the Keycloak session) stay lit, because revoking access does not sign
 * anyone out.
 */

type Layer = { title: string; detail: string; icon: LucideIcon };

// Bottom plate first: the order a request passes through them.
const LAYERS: Layer[] = [
  { title: "Keycloak sign-in", detail: "One session shared by every connected app.", icon: KeyRound },
  { title: "MFA for admins", detail: "TOTP required for SuperAdmin and Admin.", icon: ShieldCheck },
  { title: "Account tier", detail: "SuperAdmin, Admin or Employee decides what you manage.", icon: Users },
  { title: "Access Matrix", detail: "Role by application, checked live on every request.", icon: Grid3x3 },
  { title: "Audit trail", detail: "Each change is recorded in the same transaction.", icon: ScrollText },
];

// The plates from this index up depend on the Finance App grant.
const FIRST_GRANT_LAYER = 3;

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slash-copper focus-visible:ring-offset-2 focus-visible:ring-offset-slash-obsidian";

function PlateFace({ index, granted }: { index: number; granted: boolean }) {
  const Icon = LAYERS[index].icon;

  // The matrix plate shows a small grid whose centre cell is the live grant.
  if (index === 3) {
    return (
      <div className="grid grid-cols-3 gap-1.5">
        {Array.from({ length: 9 }, (_, cell) => {
          const on = cell === 4 ? granted : [0, 2, 6, 7].includes(cell);

          return (
            <span
              key={cell}
              className={cn(
                "size-4 rounded-[4px] border transition-colors duration-500",
                on ? "border-slash-copper bg-slash-copper/80" : "border-slash-graphite bg-slash-onyx"
              )}
            />
          );
        })}
      </div>
    );
  }

  // The audit plate shows log lines; the first one is the grant's last event.
  if (index === 4) {
    return (
      <div className="flex w-24 flex-col gap-1.5">
        {[0.9, 0.65, 0.8].map((width, line) => (
          <span
            key={line}
            style={{ width: `${width * 100}%` }}
            className={cn(
              "h-1.5 rounded-full transition-colors duration-500",
              line === 0 && !granted ? "bg-slash-fog" : "bg-slash-slate"
            )}
          />
        ))}
      </div>
    );
  }

  return <Icon className="size-7 text-slash-copper/80" strokeWidth={1.5} aria-hidden />;
}

function AccessStack({ granted, active, open }: { granted: boolean; active: number | null; open: boolean }) {
  const reduce = useReducedMotion();
  const spring = reduce
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 140, damping: 20 };

  return (
    <div aria-hidden="true" className="relative h-[26rem] w-full [perspective:1400px]">
      <motion.div
        className="absolute top-1/2 left-1/2 size-52 -translate-x-1/2 -translate-y-1/2 [transform-style:preserve-3d]"
        style={{ rotateX: 60, rotateZ: -42 }}
        animate={{ y: open ? 70 : 30 }}
        transition={spring}
      >
        {LAYERS.map((layer, index) => {
          const live = index < FIRST_GRANT_LAYER || granted;
          const lit = active === index;
          // The colour change travels up the stack when granting and back
          // down when revoking, so it reads as a wave through the layers.
          const delay = granted ? index * 70 : (LAYERS.length - 1 - index) * 70;

          return (
            <motion.div
              key={layer.title}
              className={cn(
                "absolute inset-0 flex items-center justify-center rounded-xl border transition-[background-color,border-color] duration-500",
                live
                  ? "border-slash-smoke bg-slash-carbon"
                  : "border-slash-graphite bg-slash-onyx",
                lit && "border-slash-copper"
              )}
              style={{ transitionDelay: `${reduce ? 0 : delay}ms` }}
              animate={{ z: open ? index * 52 : index * 14 }}
              transition={spring}
            >
              <PlateFace index={index} granted={granted} />
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}

export function AccessHero() {
  const reduce = useReducedMotion();

  const [hovered, setHovered] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [granted, setGranted] = useState(true);
  const [active, setActive] = useState<number | null>(null);

  // Reduced motion keeps the stack open, so nothing depends on a hover.
  const open = hovered || tapped || active !== null || !!reduce;

  return (
    <section className="relative overflow-hidden" aria-labelledby="hero-title">

      <div className="mx-auto grid w-full max-w-screen-2xl gap-8 px-6 pt-4 pb-10 md:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:px-16 lg:pt-4 lg:pb-14">
        <div className="stagger flex flex-col gap-6">
          <span className="animate-fade-up font-mono text-xs tracking-[0.2em] text-slash-copper uppercase">
            Identity &amp; Access Management
          </span>
          <h1
            id="hero-title"
            className="animate-fade-up text-5xl leading-[1.05] font-semibold tracking-tight text-slash-paper md:text-6xl lg:text-[4.75rem]"
          >
            Sign in once. Every access, <span className="text-slash-copper">decided live.</span>
          </h1>
          <p className="animate-fade-up max-w-md text-base leading-relaxed text-slash-bone">
            Keycloak owns who you are. This portal decides what you can reach, by role, and
            re-checks it on every request. Take access away and the app locks the user out on the
            next click.
          </p>
          <div className="animate-fade-up flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="/sign-in"
              className={cn(
                "rounded-md bg-slash-copper px-6 py-3 text-center text-sm font-medium text-slash-obsidian transition-opacity duration-200 hover:opacity-90 active:scale-[0.98]",
                focusRing
              )}
            >
              Sign in
            </Link>
            <a
              href="#how-it-works"
              className={cn(
                "rounded-md border border-slash-graphite px-6 py-3 text-center text-sm font-medium text-slash-paper transition-colors hover:bg-slash-onyx",
                focusRing
              )}
            >
              How it works
            </a>
          </div>
          <p className="animate-fade-up text-xs text-slash-fog">
            Redirects to Keycloak. This app never sees your password.
          </p>
        </div>

        <div className="animate-scale-in flex flex-col gap-5">
          {/* The stack opens on hover; tapping it does the same on touch screens. */}
          <div
            onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(true)}
            onPointerLeave={() => setHovered(false)}
            onClick={() => setTapped((value) => !value)}
          >
            <AccessStack granted={granted} active={active} open={open} />
          </div>

          <ol className="grid gap-1.5" aria-label="What a request passes through">
            {LAYERS.map((layer, index) => {
              const live = index < FIRST_GRANT_LAYER || granted;

              return (
                <li
                  key={layer.title}
                  onPointerEnter={() => setActive(index)}
                  onPointerLeave={() => setActive(null)}
                  className={cn(
                    "flex items-baseline gap-3 rounded-md border px-3 py-2 transition-colors duration-300",
                    active === index ? "border-slash-smoke bg-slash-carbon" : "border-transparent"
                  )}
                >
                  <span className="font-mono text-xs text-slash-fog">0{index + 1}</span>
                  <span className={cn("text-sm font-medium", live ? "text-slash-paper" : "text-slash-ash")}>
                    {layer.title}
                  </span>
                  <span className="hidden text-xs text-slash-fog sm:inline">{layer.detail}</span>
                </li>
              );
            })}
          </ol>

          <div className="flex items-center justify-between gap-4 rounded-lg border border-slash-graphite bg-slash-carbon p-4">
            <div className="min-w-0">
              <p className="font-mono text-[10px] tracking-[0.15em] text-slash-fog uppercase">
                Employee, Finance App
              </p>
              <p
                aria-live="polite"
                className={cn(
                  "mt-1 flex items-center gap-1.5 text-sm",
                  granted ? "text-slash-paper" : "text-slash-silver"
                )}
              >
                {granted ? (
                  <>
                    <Check className="size-4 shrink-0 text-slash-copper" aria-hidden />
                    Access granted. Opens with no second sign-in.
                  </>
                ) : (
                  <>
                    <Lock className="size-4 shrink-0 text-slash-fog" aria-hidden />
                    Revoked. Locked out on the next request, still signed in.
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={granted}
              aria-label="Employee access to the Finance App"
              onClick={() => setGranted((value) => !value)}
              className={cn(
                "relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-300",
                granted ? "border-slash-copper bg-slash-copper" : "border-slash-graphite bg-slash-slate",
                focusRing
              )}
            >
              <span
                className={cn(
                  "absolute top-1/2 left-[3px] size-5 -translate-y-1/2 rounded-full bg-slash-obsidian transition-transform duration-300",
                  granted && "translate-x-5"
                )}
              />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
