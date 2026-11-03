import { UiText } from "@/languages/UiText";
import { usePersonalization } from "../../store/personalizationStore";
export function SidebarPositionControls() {
  const prefs = usePersonalization();
  return (
    <section className="space-y-3 py-4">
      <h3 className="text-xs uppercase tracking-widest text-text-tertiary">
        <UiText id="2a37d4c79a82" />
      </h3>
      <p className="text-xs text-text-secondary">
        <UiText id="1e1ea3157596" />
      </p>
      <div className="grid grid-cols-2 gap-2">
        {["left", "right", "top", "bottom"].map((side) => (
          <button
            key={side}
            type="button"
            aria-pressed={prefs.sidebarPosition === side}
            onClick={() => prefs.patch({ sidebarPosition: side })}
            className={`rounded-xl border p-3 bg-bg-panel text-text-primary cursor-pointer ${prefs.sidebarPosition === side ? "border-text-secondary" : "border-border-primary"}`}
          >
            <span
              className="flex h-12 gap-1 rounded-lg bg-black/20 p-1"
              style={{
                flexDirection:
                  side === "right"
                    ? "row-reverse"
                    : side === "top"
                      ? "column"
                      : side === "bottom"
                        ? "column-reverse"
                        : "row",
              }}
            >
              <span
                className={
                  side === "top" || side === "bottom"
                    ? "h-2 w-full rounded bg-white/25"
                    : "w-5 h-full rounded bg-white/25"
                }
              />
              <span className="flex-1 space-y-1 p-1">
                <i className="block h-px w-3/4 bg-white/20" />
                <i className="block h-px w-1/2 bg-white/15" />
              </span>
            </span>
            <span className="block mt-2 text-xs capitalize">{side}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
