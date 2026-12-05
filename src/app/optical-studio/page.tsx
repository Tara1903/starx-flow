import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "StarX Design Studio",
  robots: { index: false, follow: false, noarchive: true },
};

export default async function OpticalStudioPage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { section } = await searchParams;
  const { DesignStudio } = await import("./DesignStudio");
  return <DesignStudio initial={section} />;
}
