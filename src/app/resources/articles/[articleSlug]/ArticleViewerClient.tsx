"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Copy } from "lucide-react";
import type { ARTICLES_DATABASE } from "./articleData";
import { PublicClosingBand, PublicHero } from "@/components/PublicStory";

export function ArticleViewerClient({
  article,
}: {
  article: (typeof ARTICLES_DATABASE)[string];
}) {
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState("");

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
      setStatus("Link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatus("Copy this address from your browser bar.");
    }
  };

  return (
    <article className="sx-surface-obsidian">
      <PublicHero
        section={`${article.category} · ${article.readTime}`}
        title={article.title}
        lead={article.intro}
        showActions={false}
      />

      <div className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <nav
            aria-label="Article contents"
            className="lg:col-span-4 lg:sticky lg:top-28 rounded-2xl border border-[#0D4729] bg-[#010B06] p-5 space-y-4"
            data-optical-capture="box"
          >
            <Link
              href="/resources"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[#34D399] hover:text-[#D6F7E8]"
            >
              <ArrowLeft size={13} />
              <span>All resources</span>
            </Link>

            <div className="space-y-1.5 border-t border-[#0D4729] pt-4">
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#4E9D77] mb-2">
                In this guide
              </p>
              {article.sections.map((sec, idx) => (
                <a
                  key={sec.heading}
                  href={`#part-${idx}`}
                  className="block py-1.5 text-sm text-[#A4C7B5] hover:text-[#FAFAFA] transition-colors"
                  data-optical-capture="text"
                >
                  {sec.heading}
                </a>
              ))}
            </div>

            <div className="border-t border-[#0D4729] pt-4 space-y-2">
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#1E623D] bg-[#071D13] text-xs font-medium text-[#D6F7E8] hover:border-[#34D399] transition-colors cursor-pointer"
              >
                {copied ? <Check size={13} className="text-[#34D399]" /> : <Copy size={13} />}
                <span>Copy article link</span>
              </button>
              {status && (
                <p role="status" className="text-[11px] font-mono text-[#34D399]">
                  {status}
                </p>
              )}
            </div>
          </nav>

          <div className="lg:col-span-8 space-y-14">
            {article.sections.map((sec, idx) => (
              <section key={sec.heading} id={`part-${idx}`} className="space-y-4 scroll-mt-28">
                <h2 className="sx-display-md" data-optical-capture="text">
                  {sec.heading}
                </h2>
                {sec.paragraphs.map((p, pIdx) => (
                  <p key={pIdx} className="sx-body text-[#E3F3E8]" data-optical-capture="text">
                    {p}
                  </p>
                ))}
                {sec.listItems && (
                  <ul className="space-y-2.5 pl-5 list-disc text-sm text-[#A4C7B5] leading-relaxed">
                    {sec.listItems.map((item) => (
                      <li key={item} data-optical-capture="text">
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
                {sec.snippet && (
                  <figure
                    className="rounded-xl border border-[#0D4729] bg-[#010B06] overflow-hidden"
                    data-optical-capture="box"
                  >
                    <figcaption className="px-4 py-2.5 border-b border-[#0D4729] text-xs font-mono text-[#34D399]">
                      {sec.snippet.title}
                    </figcaption>
                    <pre className="p-4 text-xs font-mono text-[#D6F7E8] overflow-x-auto leading-relaxed">
                      {sec.snippet.code}
                    </pre>
                  </figure>
                )}
              </section>
            ))}

            <div className="pt-8 border-t border-[#0D4729]">
              <Link href="/demo" className="sx-text-action">
                <span>Request a workspace walkthrough</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      </div>

      <PublicClosingBand />
    </article>
  );
}
