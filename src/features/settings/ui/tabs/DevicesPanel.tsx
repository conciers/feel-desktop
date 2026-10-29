import { useEffect, useState } from "react";

import { api } from "@/shared/api";

export function DevicesPanel() {
  const [sessions, setSessions] = useState<
      Awaited<ReturnType<typeof api.listSessions>>
    >([]),
    [message, setMessage] = useState("Loading sessions…"),
    [busy, setBusy] = useState("");

  useEffect(() => {
    let live = true;
    api
      .listSessions()
      .then((s) => {
        if (live) {
          setSessions(s);
          setMessage("");
        }
      })
      .catch(() => {
        if (live) setMessage("Could not load sessions. Try reopening Devices.");
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <section className="space-y-3">
      <h3>Signed-in devices</h3>
      <p className="text-sm text-text-secondary">
        Locations are approximate. A labeled time zone is shown if network location was not provided.
      </p>
      {sessions.map((s) => (
        <div
          key={s.id}
          className="group rounded-2xl border border-border-primary bg-bg-panel/60 p-5 flex items-center gap-3"
        >
          <div className="flex-1 min-w-0">
            <strong>
              {s.device}
              {s.current ? " · This session" : ""}
            </strong>
            <p className="text-sm text-text-secondary my-2">{!s.location || s.location === "Location unavailable" ? (s.current ? `${Intl.DateTimeFormat().resolvedOptions().timeZone} · time zone` : "Not recorded at sign-in") : s.location}</p>
            {s.createdAt && (
              <span className="text-xs text-text-secondary">
                Signed in {new Date(s.createdAt).toLocaleString()}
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
              {busy === s.id ? "Terminating…" : "Terminate session"}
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
