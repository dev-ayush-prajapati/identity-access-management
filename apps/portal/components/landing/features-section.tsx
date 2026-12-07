"use client";

import InkOrbitFeatures from "@/components/ui/ink-orbit-features";

// The diagram follows the app's theme through CSS: the component's "follow"
// mode reads the `.dark` class that next-themes puts on <html>. No theme value
// is read in JavaScript, so the server and the client render identical HTML
// (reading the resolved theme here caused a hydration mismatch, because
// next-themes sets it before React hydrates).
export function FeaturesSection() {
  return <InkOrbitFeatures theme="follow" brand="IAM Portal" />;
}
