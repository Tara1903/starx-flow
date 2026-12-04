import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "StarX Optical Studio",
  robots: { index: false, follow: false, noarchive: true },
};

export default async function OpticalStudioPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  const { OpticalStudio } = await import("./OpticalStudio");
  return <OpticalStudio />;
}
