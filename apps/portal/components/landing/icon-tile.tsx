import type { LucideIcon } from "lucide-react";

// The one icon treatment used on the landing page: 20px lucide icon, 1.75
// stroke, in a 40px rounded muted square.
export function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-foreground">
      <Icon className="size-5" strokeWidth={1.75} aria-hidden />
    </div>
  );
}
