"use client";

export default function ErrorView({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <section
      className="min-h-[70vh] flex items-center bg-[#010B06] text-[#FAFAFA] pt-28 pb-20"
      role="alert"
    >
      <div className="sx-wrap max-w-xl space-y-5">
        <div className="sx-eyebrow">
          <span className="sx-eyebrow-rule" />
          <span>Unexpected Error</span>
        </div>
        <h1 className="sx-display-md">This page could not load.</h1>
        <p className="sx-body">
          A rendering error interrupted this view. Retry loading the page below.
        </p>
        <button type="button" className="sx-cta-primary cursor-pointer" onClick={reset}>
          Try again
        </button>
      </div>
    </section>
  );
}
