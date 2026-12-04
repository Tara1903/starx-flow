import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

export default function NotFound() {
  return (
    <section
      className="min-h-[75vh] flex items-center bg-[#010B06] text-[#FAFAFA] pt-10 sm:pt-28 pb-20"
      data-optical-capture="box"
    >
      <div className="sx-wrap max-w-2xl space-y-6">
        <div className="sx-eyebrow" data-optical-capture="text">
          <span className="sx-eyebrow-rule" />
          <span>404 · Not Found</span>
        </div>
        <h1 className="sx-display-lg" data-optical-capture="text">
          This page is not at{" "}
          <span className="text-[#A4C7B5] font-normal">this address.</span>
        </h1>
        <p className="sx-lead" data-optical-capture="text">
          The link may have moved or been updated. Return to the homepage or explore the StarX Flow platform overview.
        </p>
        <div className="flex flex-wrap items-center gap-4 pt-2">
          <Link href="/" className="sx-cta-primary">
            <span>Back to home</span>
            <ArrowUpRight size={16} />
          </Link>
          <Link href="/product" className="sx-cta-secondary">
            <span>Platform overview</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </section>
  );
}
