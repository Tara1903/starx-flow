import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { CommandSessionProvider } from "@/components/command/CommandContext";
import { CommandShell } from "@/components/command/CommandShell";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-command-sans",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "StarX Command 2.0",
  robots: { index: false, follow: false },
};

export default function CommandLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      data-surface="command"
      className={`${geist.variable} font-[family-name:var(--font-command-sans)] min-h-screen bg-canvas text-ink`}
    >
      <CommandSessionProvider>
        <CommandShell>{children}</CommandShell>
      </CommandSessionProvider>
    </div>
  );
}
