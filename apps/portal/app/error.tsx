"use client";

import { ThemeToggle } from "@/components/theme-toggle";
import Link from "next/link";
import { useEffect } from "react";

// Catches an error thrown while rendering any page below the root layout, so a
// failed database read or a bad render shows this instead of a blank screen.
// The message is deliberately generic: error.message can carry internals.
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="bg-slash-obsidian text-slash-bone relative flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <h1 className="text-slash-paper text-2xl font-semibold tracking-tight">
        Something went wrong
      </h1>
      <p className="text-slash-fog max-w-sm text-sm">
        The page couldn&apos;t load. Your data wasn&apos;t changed. Try again, or go back home.
      </p>
      {error.digest && (
        <p className="text-slash-fog font-mono text-xs">Reference: {error.digest}</p>
      )}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="bg-slash-copper rounded-md px-6 py-2.5 text-sm font-medium text-slash-obsidian transition-opacity hover:opacity-90"
        >
          Try again
        </button>
        <Link
          href="/"
          className="border-slash-paper/60 text-slash-paper hover:bg-slash-paper/10 rounded-md border px-6 py-2.5 text-sm font-medium transition-colors"
        >
          Home
        </Link>
      </div>
    </main>
  );
}
