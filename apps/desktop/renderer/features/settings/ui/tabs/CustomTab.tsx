import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  LuImage,
  LuDisc3,
  LuAudioLines,
  LuMousePointer2,
  LuSlidersHorizontal,
  LuUpload,
  LuLink,
  LuPlus,
  LuCheck,
  LuTrash2,
} from "react-icons/lu";
import { useTranslation } from "@/languages";
import { MEDIA_FILE_ACCEPT } from "@/shared/media/mediaFiles";
import { customMedia, useCustomMedia } from "@/shared/media/customMedia";
import { usePersonalization } from "../../store/personalizationStore";
import {
  CUSTOM_SLOTS,
  useCustomLibrary,
  importCustomAsset,
  applyCustomAsset,
  clearCustomAsset,
  type CustomTarget,
} from "../../store/customLibrary";
import { ThemePresets } from "./ThemePresets";
import { FlatRange } from "@/shared/ui/FlatRange";
const targets = [
  { id: "background", icon: LuImage },
  { id: "cover", icon: LuDisc3 },
  { id: "visualizer", icon: LuAudioLines },
  { id: "cursor", icon: LuMousePointer2 },
  { id: "slider", icon: LuSlidersHorizontal },
] as const;
function Preview({ target }: { target: CustomTarget }) {
  const media = useCustomMedia(CUSTOM_SLOTS[target]);
  if (!media) return null;
  return media.type.startsWith("video/") ? (
    <video
      src={media.url}
      autoPlay
      muted
      loop
      playsInline
      className="absolute inset-0 w-full h-full object-cover"
    />
  ) : (
    <img
      src={media.url}
      alt=""
      className="absolute inset-0 w-full h-full object-cover"
    />
  );
}
export function CustomTab() {
  const { t } = useTranslation(),
    prefs = usePersonalization(),
    { assets, remove } = useCustomLibrary();
  const [target, setTarget] = useState<CustomTarget>("background"),
    [tab, setTab] = useState("library"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [link, setLink] = useState<string | null>(null),
    [demo, setDemo] = useState(65);
  const input = useRef<HTMLInputElement>(null);
  async function attempt(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not apply customization.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function importFile(file: File) {
    const asset = await importCustomAsset(file);
    await applyCustomAsset(target, asset);
    setTab("library");
  }
  const mode = prefs.customModes?.[target] || "always";
  return (
    <section className="mx-auto w-full max-w-[780px] space-y-7 py-2">
      <div
        className="grid grid-cols-5 gap-2 sm:gap-3"
        role="tablist"
        aria-label={t("settings.custom.categories")}
      >
        {targets.map(({ id, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={target === id}
            onClick={() => setTarget(id)}
            className="min-w-0 border-0 bg-transparent p-0 cursor-pointer group"
          >
            <span
              className={`relative grid h-[64px] sm:h-[78px] place-items-center overflow-hidden rounded-[15px] bg-white/[.035] border transition-all duration-200 ${target === id ? "border-white/35" : "border-transparent group-hover:border-white/15"}`}
            >
              <Preview target={id} />
              <Icon size={22} className="text-white/30" />
              {target === id && (
                <motion.span
                  layoutId="custom-active"
                  className="absolute inset-x-5 bottom-0 h-[2px] bg-white rounded-full"
                />
              )}
            </span>
            <span
              className={`block mt-2 text-[11px] sm:text-xs truncate ${target === id ? "text-text-primary" : "text-text-tertiary"}`}
            >
              {t(`settings.custom.${id}`)}
            </span>
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm font-semibold">
          {t("settings.custom.mode")}
        </span>
        <div className="flex rounded-xl border border-white/[.06] bg-black/15 p-[2px]">
          {(["always", "no-cover"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() =>
                prefs.patch({
                  customModes: { ...prefs.customModes, [target]: value },
                })
              }
              className="relative isolate rounded-[10px] px-5 py-2 text-xs border-0 bg-transparent text-text-primary cursor-pointer"
            >
              {mode === value && (
                <motion.span
                  layoutId="custom-mode"
                  className="absolute inset-0 -z-10 rounded-[10px] bg-white/10"
                />
              )}
              {t(
                value === "always"
                  ? "settings.custom.always"
                  : "settings.custom.if_no_cover",
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-4 border-b border-white/[.06] pb-3">
        <button
          type="button"
          onClick={() => setTab("library")}
          className={`p-0 bg-transparent border-0 font-semibold text-sm cursor-pointer ${tab === "library" ? "text-text-primary" : "text-text-tertiary"}`}
        >
          {t("settings.custom.library")}
        </button>
        <button
          type="button"
          onClick={() => setTab("presets")}
          className={`p-0 bg-transparent border-0 font-semibold text-sm cursor-pointer ${tab === "presets" ? "text-text-primary" : "text-text-tertiary"}`}
        >
          {t("settings.custom.presets")}
        </button>
        <span className="flex-1" />
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          aria-label={t("settings.custom.import_file")}
          className="border-0 bg-transparent text-text-secondary hover:text-text-primary cursor-pointer disabled:opacity-40"
        >
          <LuUpload size={17} />
        </button>
        <button
          type="button"
          onClick={() => setLink(link === null ? "" : null)}
          aria-label={t("settings.custom.import_link")}
          className="border-0 bg-transparent text-text-secondary hover:text-text-primary cursor-pointer"
        >
          <LuLink size={17} />
        </button>
      </div>
      <input
        ref={input}
        hidden
        type="file"
        accept={MEDIA_FILE_ACCEPT}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void attempt(() => importFile(file));
        }}
      />
      <AnimatePresence mode="wait">
        <motion.div
          key={tab + target}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -3 }}
          transition={{ duration: 0.16 }}
        >
          {tab === "presets" ? (
            <ThemePresets />
          ) : (
            <div className="space-y-5">
              {link !== null && (
                <form
                  className="flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void attempt(async () => {
                      const url = new URL(link);
                      if (url.protocol !== "https:")
                        throw new Error("Use an HTTPS media URL.");
                      const response = await fetch(url, {
                        signal: AbortSignal.timeout(30000),
                      });
                      if (
                        !response.ok ||
                        Number(response.headers.get("content-length")) >
                          100 * 1024 * 1024
                      )
                        throw new Error("Could not download this file.");
                      const reader = response.body?.getReader();
                      if (!reader) throw new Error("Could not read this file.");
                      const chunks: Uint8Array<ArrayBuffer>[] = [];
                      let size = 0;
                      while (true) {
                        const { value, done } = await reader.read();
                        if (done) break;
                        size += value.byteLength;
                        if (size > 100 * 1024 * 1024) {
                          await reader.cancel();
                          throw new Error("Choose a file under 100 MB.");
                        }
                        chunks.push(new Uint8Array(value));
                      }
                      await importFile(
                        new File(
                          chunks,
                          url.pathname.split("/").pop() || "media.mp4",
                          {
                            type:
                              response.headers
                                .get("content-type")
                                ?.split(";")[0] || "",
                          },
                        ),
                      );
                      setLink(null);
                    });
                  }}
                >
                  <input
                    aria-label={t("settings.custom.import_link")}
                    type="url"
                    required
                    value={link}
                    onChange={(event) => setLink(event.target.value)}
                    placeholder="https://…"
                    className="flex-1 min-w-0 rounded-xl border border-white/10 bg-white/5 px-3 text-text-primary"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-white text-black border-0 px-4 py-2 text-xs cursor-pointer"
                  >
                    {t("settings.custom.add")}
                  </button>
                </form>
              )}
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  disabled={busy}
                  aria-label={t("settings.custom.default")}
                  onClick={() => void attempt(() => clearCustomAsset(target))}
                  className="rounded-2xl aspect-square border border-white/10 bg-white/[.025] text-text-secondary flex flex-col items-center justify-center gap-3 cursor-pointer"
                >
                  <span className="text-xl">×</span>
                  <span className="text-xs">
                    {t("settings.custom.default")}
                  </span>
                </button>
                {assets.map((asset) => (
                  <div key={asset.id} className="group relative aspect-square">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void attempt(() => applyCustomAsset(target, asset))
                      }
                      className={`relative w-full h-full overflow-hidden rounded-2xl border bg-black/15 cursor-pointer ${prefs.customSelected?.[target] === asset.id ? "border-white/60" : "border-white/5"}`}
                    >
                      <img
                        src={asset.preview}
                        alt={asset.name}
                        className="w-full h-full object-cover"
                      />
                      {prefs.customSelected?.[target] === asset.id && (
                        <LuCheck
                          className="absolute top-2 right-2 rounded-full bg-black/60 text-white p-1"
                          size={22}
                        />
                      )}
                      <span className="absolute bottom-0 inset-x-0 px-2 py-2 text-[10px] text-white truncate bg-gradient-to-t from-black/80 to-transparent">
                        {asset.name}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={t("settings.custom.remove")}
                      onClick={() =>
                        void attempt(async () => {
                          await customMedia(`custom-library:${asset.id}`, null);
                          remove(asset.id);
                        })
                      }
                      className="absolute top-2 left-2 p-1.5 border-0 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                    >
                      <LuTrash2 size={12} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => input.current?.click()}
                  className="rounded-2xl aspect-square border border-dashed border-white/15 hover:bg-white/5 transition-colors bg-transparent text-text-tertiary grid place-content-center gap-2 text-xs cursor-pointer"
                >
                  <LuPlus size={22} className="mx-auto" />
                  {t("settings.custom.add")}
                </button>
              </div>
              {target === "slider" && (
                <FlatRange
                  aria-label={t("settings.custom.slider")}
                  value={demo}
                  onChange={(event) => setDemo(Number(event.target.value))}
                  className="w-full"
                />
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      {busy && (
        <p role="status" className="text-xs text-text-secondary animate-pulse">
          {t("settings.custom.processing")}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-300">
          {error}
        </p>
      )}
    </section>
  );
}
