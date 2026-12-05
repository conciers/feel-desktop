import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { useEffect, useState } from "react";
import { api } from "@/shared/api";
export function DiscordLinkCard() {
  const uiLabel = useUiLabel();

  const [connection, setConnection] = useState<Awaited<
      ReturnType<typeof api.getDiscordConnection>
    > | null>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    const refresh = () =>
      void api
        .getDiscordConnection()
        .then((value) => {
          if (live) setConnection(value);
        })
        .catch(() => {
          if (live) setMessage("Account linking status is unavailable.");
        });
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  async function connect() {
    setBusy(true);
    setMessage("");
    try {
      if (connection?.connected) {
        await api.unlinkDiscord();
        setConnection(await api.getDiscordConnection());
      } else {
        const { url } = await api.startDiscordLink();
        if (!url.startsWith("https://discord.com/oauth2/authorize?"))
          throw new Error("Invalid authorization address.");
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not link Discord.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="feel-glass rounded-2xl p-5 flex flex-col gap-3">
      <div className="flex items-center gap-3">
        {connection?.profile?.avatarUrl && (
          <img
            src={connection.profile.avatarUrl}
            alt=""
            className="h-12 w-12 rounded-xl"
          />
        )}
        <div className="flex-1">
          <h3 className="m-0 text-base font-semibold">
            <UiText id="dea6455410d4" />
          </h3>
          <p className="m-0 mt-1 text-sm text-text-secondary">
            {connection?.connected
              ? `Linked as ${connection.profile?.displayName || connection.profile?.username}`
              : uiLabel("Link your Discord identity to your Feel profile.")}
          </p>
        </div>
      </div>
      <button
        type="button"
        disabled={busy || (!connection?.configured && !connection?.connected)}
        onClick={() => void connect()}
        className="self-start px-4 py-2 rounded-xl bg-text-primary text-bg-primary border-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {busy
          ? uiLabel("Please wait…")
          : connection?.connected
            ? uiLabel("Unlink Discord")
            : uiLabel("Link Discord account")}
      </button>
      {connection && !connection.configured && (
        <p className="text-xs text-text-secondary m-0">
          <UiText id="a9e30c1ab9fb" />
        </p>
      )}
      <p role="status" className="text-xs text-text-secondary m-0">
        {message}
      </p>
    </section>
  );
}
