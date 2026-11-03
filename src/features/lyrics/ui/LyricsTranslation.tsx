import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import Dialog from "@/shared/ui/Dialog";
import MenuSelect from "@/shared/ui/MenuSelect";
import { SETTINGS_GLASS_SURFACE } from "@/shared/ui/dialogSurface";
import { useEffect, useState, useRef } from "react";
const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "ar", label: "Arabic" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "de", label: "German" },
  { value: "ru", label: "Russian" },
  { value: "ja", label: "Japanese" },
  { value: "ko", label: "Korean" },
  { value: "pt", label: "Portuguese" },
  { value: "tr", label: "Turkish" },
  { value: "zh-CN", label: "Chinese" },
];
export function LyricsTranslation({
  text,
  onClose,
}: {
  text: string;
  onClose: () => void;
}) {
  const uiLabel = useUiLabel();

  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [text]);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const [language, setLanguage] = useState(
      LANGUAGE_OPTIONS.some((l) => l.value === navigator.language.split("-")[0])
        ? navigator.language.split("-")[0]
        : "en",
    ),
    [result, setResult] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    setResult("");
    setError("");
    setCopied(false);
    request.current?.abort();
    setBusy(false);
  }, [text, language]);
  const translate = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const chunks = text.match(/[\s\S]{1,1200}(?:\n|$)|[\s\S]{1,1200}/g) || [];
      let translated = "";
      for (const chunk of chunks) {
        const r = await fetch(
          "https://translate.googleapis.com/translate_a/single?" +
            new URLSearchParams({
              client: "gtx",
              sl: "auto",
              tl: language,
              dt: "t",
              q: chunk,
            }),
          {
            credentials: "omit",
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(12000),
            ]),
          },
        );
        if (!r.ok) throw Error("Translation is temporarily unavailable.");
        const body = await r.json();
        if (!Array.isArray(body[0])) throw Error("Translation is unavailable.");
        translated += body[0].map((line: any) => line[0] || "").join("");
      }
      if (!controller.signal.aborted) setResult(translated);
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "Translation failed");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      maxWidth={960}
      className={"p-0 h-[min(700px,82vh)] " + SETTINGS_GLASS_SURFACE}
    >
      <header className="flex items-start gap-4 px-6 py-5 border-b border-white/10">
        <span className="grid place-items-center rounded-2xl h-11 w-11 bg-white/5 text-text-primary">
          <svg
            width="23"
            height="23"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z" />
          </svg>
        </span>
        <div className="flex-1">
          <h2 className="m-0 text-xl font-semibold text-text-primary">
            <UiText id="4ce39e0b0c3f" />
          </h2>
          <p className="mb-0 mt-1 text-sm text-text-secondary">
            <UiText id="e7d65c70e261" />
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={uiLabel("Close translation")}
          className="grid place-items-center h-8 w-8 rounded-full border-0 bg-transparent hover:bg-white/10 text-text-secondary cursor-pointer"
        >
          ×
        </button>
      </header>
      <div className="px-6 py-4 flex items-center gap-3 flex-wrap">
        <span className="text-sm text-text-secondary">
          <UiText id="a1ba65cc7ab6" />
        </span>
        <MenuSelect
          options={LANGUAGE_OPTIONS}
          value={language}
          onChange={setLanguage}
          align="start"
          aria-label={uiLabel("Translation language")}
          className="min-w-40 !h-10 !rounded-xl"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setCopied(false);
            void translate();
          }}
          className="ml-auto h-10 px-6 rounded-full border-0 bg-text-primary text-bg-primary font-medium text-sm cursor-pointer transition-transform active:scale-95 disabled:opacity-40"
        >
          {busy
            ? uiLabel("Translating…")
            : result
              ? uiLabel("Translate again")
              : uiLabel("Translate")}
        </button>
      </div>
      {error && (
        <p
          role="alert"
          className="mx-6 rounded-xl px-4 py-3 bg-red-400/10 text-red-400 text-sm"
        >
          {error}
        </p>
      )}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-3 px-6 pb-4">
        <article className="min-h-0 flex flex-col rounded-2xl bg-black/5 dark:bg-white/[.035] border border-black/5 dark:border-white/[.05]">
          <h3 className="m-0 px-5 py-3 text-xs font-medium uppercase tracking-wider text-text-tertiary border-b border-white/5">
            <UiText id="c0a8060f3b11" />
          </h3>
          <div
            dir="auto"
            className="overflow-y-auto p-5 whitespace-pre-wrap text-[17px] leading-relaxed text-text-secondary"
          >
            {text}
          </div>
        </article>
        <article className="min-h-0 flex flex-col rounded-2xl bg-black/5 dark:bg-white/[.035] border border-black/5 dark:border-white/[.05]">
          <h3 className="m-0 px-5 py-3 text-xs font-medium uppercase tracking-wider text-text-tertiary border-b border-white/5">
            {LANGUAGE_OPTIONS.find((l) => l.value === language)?.label}
          </h3>
          <div
            aria-live="polite"
            dir={language === "ar" ? "rtl" : "auto"}
            className="overflow-y-auto p-5 whitespace-pre-wrap text-[17px] leading-relaxed text-text-primary"
          >
            {busy ? (
              <span className="text-text-tertiary animate-pulse">
                <UiText id="b4d0822808ba" />
              </span>
            ) : (
              result || (
                <span className="text-text-tertiary text-sm">
                  <UiText id="a3124647bd69" />
                </span>
              )
            )}
          </div>
        </article>
      </div>
      <footer className="px-6 pb-5 flex items-center justify-between gap-4">
        <span className="text-[11px] text-text-tertiary">
          <UiText id="1cf6f4d9ada2" />
        </span>
        <button
          type="button"
          disabled={!result || busy}
          onClick={() =>
            void navigator.clipboard
              .writeText(result)
              .then(() => setCopied(true))
          }
          className="text-xs px-3 py-2 rounded-lg bg-white/5 border-0 text-text-secondary hover:bg-white/10 disabled:opacity-30 cursor-pointer"
        >
          {copied ? uiLabel("Copied") : uiLabel("Copy translation")}
        </button>
      </footer>
    </Dialog>
  );
}
