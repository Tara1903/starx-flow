"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function DashboardSettingsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set("section", "settings");
    router.replace(`/dashboard?${params.toString()}`);
  }, [router]);

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center font-sans">
      <div className="w-8 h-8 rounded-full border-2 border-divider/20 border-t-action-hover animate-spin mb-3" />
      <p className="text-xs font-medium text-ink-secondary">
        Opening workspace settings
      </p>
    </div>
  );
}
