import { ThemeToggle } from "@/components/theme-toggle";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="bg-slash-obsidian text-slash-bone relative flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <p className="text-slash-copper font-mono text-sm">404</p>
      <h1 className="text-slash-paper text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-slash-fog max-w-sm text-sm">
        That page doesn&apos;t exist, or you don&apos;t have access to it.
      </p>
      <Link
        href="/"
        className="bg-slash-copper rounded-md px-6 py-2.5 text-sm font-medium text-slash-obsidian transition-opacity hover:opacity-90"
      >
        Go home
      </Link>
    </main>
  );
}
