import { memo } from "react";
export const PlainLyrics = memo(function PlainLyrics({
  text,
  fontSize = 32,
}: {
  text: string;
  fontSize?: number;
}) {
  const verses = text
    .replace(/\r\n?/g, "\n")
    .trim()
    .split(/\n\s*\n/);
  return (
    <div
      role="region"
      aria-label="Unsynchronized lyrics"
      tabIndex={0}
      className="absolute inset-0 overflow-y-auto overscroll-contain px-6 py-14 sm:px-10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/20"
      style={{
        maskImage:
          "linear-gradient(transparent, black 28px, black calc(100% - 28px), transparent)",
      }}
    >
      <div className="mx-auto w-full max-w-[620px] pb-16">
        <div className="mb-9 flex items-center gap-2 text-[11px] font-medium tracking-wide text-white/55">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-white/35"
          />
          Unsynced lyrics{" "}
          <span className="text-white/30">· Scroll to read</span>
        </div>
        <div
          className="flex flex-col gap-9"
          style={{ fontSize: Math.max(20, Math.min(44, fontSize)) }}
        >
          {verses.map((verse, index) => (
            <p
              key={index}
              dir="auto"
              className="m-0 whitespace-pre-line break-words font-semibold leading-[1.65] tracking-[-0.025em] text-white/85 selection:bg-white/20"
            >
              {verse}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
});
