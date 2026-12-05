import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { useEffect, useState } from "react";

import { api } from "@/shared/api";

export function DevicesPanel() {
  const uiLabel = useUiLabel();

  const [sessions, setSessions] = useState<
      Awaited<ReturnType<typeof api.listSessions>>
    >([]),
    [message, setMessage] = useState("Loading sessions…"),
    [busy, setBusy] = useState("");

  useEffect(() => {
    let live = true;
    const load = () =>
      api
        .listSessions()
        .then((s) => {
          if (live) {
            setSessions(s);
            setMessage("");
          }
        })
        .catch(() => {
          if (live)
            setMessage("Could not load sessions. Try reopening Devices.");
        });
    void load();
    const timer = setInterval(load, 15000);
    return () => {
      clearInterval(timer);
      live = false;
    };
  }, []);

  return (
    <section className="space-y-3">
      <h3>
        <UiText id="09828eac5cba" />
      </h3>
      <p className="text-sm text-text-secondary">
        <UiText id="f5f6e71aa7cf" />
      </p>
      {sessions.map((s) => (
        <div
          key={s.id}
          className="group rounded-2xl border border-border-primary bg-bg-panel/60 p-5 flex items-center gap-3"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/5 text-text-secondary">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              {/Android|iOS|phone|mobile/i.test(s.device) ? (
                <>
                  <rect x="6" y="2" width="12" height="20" rx="3" />
                  <path d="M10 18h4" />
                </>
              ) : (
                <>
                  <rect x="2" y="3" width="20" height="14" rx="2" />
                  <path d="M8 21h8M12 17v4" />
                </>
              )}
            </svg>
          </span>
          <div className="flex-1 min-w-0">
            <strong>
              {s.device}
              {s.current ? uiLabel(" · This session") : ""}
            </strong>
            <p className="text-sm text-text-secondary my-2">
              {!s.location || s.location === "Location unavailable"
                ? s.current
                  ? `${Intl.DateTimeFormat().resolvedOptions().timeZone} · time zone`
                  : uiLabel("Not recorded at sign-in")
                : s.location}
            </p>
            {s.createdAt && (
              <span className="text-xs text-text-secondary">
                <UiText id="0e61bfb62802" />
                {new Date(s.createdAt).toLocaleString()}
              </span>
            )}
          </div>
          {!s.current && (
            <button
              type="button"
              disabled={!!busy}
              className="rounded-xl border-0 bg-red-500/10 text-red-400 p-3 text-xs opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
              onClick={async () => {
                setBusy(s.id);
                try {
                  await api.terminateSession(s.id);
                  setSessions((all) => all.filter((x) => x.id !== s.id));
                  setMessage("Session terminated.");
                } catch {
                  setMessage("Could not terminate session.");
                } finally {
                  setBusy("");
                }
              }}
            >
              {busy === s.id
                ? uiLabel("Terminating…")
                : uiLabel("Terminate session")}
            </button>
          )}
        </div>
      ))}
      <p role="status" className="text-sm text-text-secondary">
        {message}
      </p>
    </section>
  );
}
