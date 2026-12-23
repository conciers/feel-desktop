import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { create } from "zustand";
import { useEffect, useRef, useState } from "react";
import {
  LuSend,
  LuX,
  LuMessageCircle,
  LuListMusic,
  LuPlay,
  LuLock,
  LuGlobe,
  LuShare2,
} from "react-icons/lu";
import Dialog from "@/shared/ui/Dialog";
import { UserAvatar } from "@/shared/ui/UserAvatar";
import { showToast } from "@/shared/ui/Toast";
import { api, toClientTrack } from "@/shared/api";
import { useAuthStore } from "@/features/auth/store/authStore";
import { playerEngine } from "@/features/player/engine/playerEngine";
import { notifyLibraryChanged } from "@/features/library/hooks/usePlaylists";
import { isWindowVisible } from "@/shared/utils/windowVisibility";
import { socialRequest, type Peer, type FriendLists } from "./social";
import type { Track } from "@/shared/types";
interface Embed {
  id: string;
  unavailable?: boolean;
  title?: string;
  description?: string;
  ownerName?: string;
  trackCount?: number;
  coverUrls?: string[];
}
interface DirectMessage {
  id: number;
  senderId: string;
  text: string;
  createdAt: number;
  playlist?: Embed;
}
export const useMessages = create<{
  peer: Peer | null;
  shareId: string | null;
  previewId: string | null;
}>(() => ({ peer: null, shareId: null, previewId: null }));
const button =
  "inline-flex items-center justify-center gap-2 rounded-full border-0 bg-white/10 px-4 py-2 text-sm text-text-primary cursor-pointer hover:bg-white/15 active:scale-95 transition-all disabled:opacity-35 disabled:cursor-default";
const input =
  "min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-text-primary outline-none focus:border-white/30 transition-colors";
function Covers({ urls = [] }: { urls?: string[] }) {
  return (
    <div
      className={
        "h-16 w-16 shrink-0 rounded-xl overflow-hidden bg-white/5 grid " +
        (urls.length > 1 ? "grid-cols-2" : "grid-cols-1")
      }
    >
      {urls.length ? (
        urls
          .slice(0, 4)
          .map((url, i) => (
            <img
              src={url}
              key={i}
              alt=""
              draggable={false}
              className="h-full min-h-0 w-full object-cover"
            />
          ))
      ) : (
        <LuListMusic size={26} className="m-auto text-white/40" />
      )}
    </div>
  );
}
export function PlaylistEmbed({ playlist }: { playlist: Embed }) {
  if (playlist.unavailable)
    return (
      <div className="rounded-2xl bg-white/5 border border-white/5 p-4 text-xs text-text-tertiary">
        <LuLock className="inline mr-2" />
        <UiText id="e5da0b231074" />
      </div>
    );
  return (
    <button
      type="button"
      onClick={() => useMessages.setState({ previewId: playlist.id })}
      className="flex w-full gap-3 items-center rounded-2xl border border-white/10 bg-gradient-to-br from-white/10 to-white/[.025] p-3 text-left text-text-primary cursor-pointer transition-all hover:bg-white/10 active:scale-[.98]"
    >
      <Covers urls={playlist.coverUrls} />
      <div className="min-w-0 flex-1">
        <span className="text-[9px] uppercase tracking-[.16em] text-text-tertiary">
          <UiText id="cd95b41f85dd" />
        </span>
        <strong className="block truncate text-sm mt-1">
          {playlist.title}
        </strong>
        <span className="text-xs text-text-secondary line-clamp-1">
          {playlist.ownerName} · {playlist.trackCount}
          <UiText id="fc2b7585f3f9" />
        </span>
      </div>
      <LuPlay size={19} className="shrink-0 mr-1" />
    </button>
  );
}
export function PlaylistPrivacy({
  id,
  isPublic = false,
}: {
  id: string;
  isPublic?: boolean;
}) {
  const uiLabel = useUiLabel();

  const [value, setValue] = useState(isPublic),
    [busy, setBusy] = useState(false);
  useEffect(() => setValue(isPublic), [id, isPublic]);
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={busy}
        aria-label={uiLabel("Playlist visibility")}
        title={
          value
            ? "Public · click to make private"
            : "Private · click to make public"
        }
        className={button + " !h-8 !text-xs"}
        onClick={() => {
          if (busy) return;
          setBusy(true);
          void api
            .updatePlaylist(id, { isPublic: !value })
            .then((p) => {
              setValue(p.isPublic);
              notifyLibraryChanged();
            })
            .catch((e) =>
              showToast(e.message || "Could not update playlist.", "info"),
            )
            .finally(() => setBusy(false));
        }}
      >
        {value ? <LuGlobe size={14} /> : <LuLock size={14} />}{" "}
        {value ? uiLabel("Public") : uiLabel("Private")}
      </button>
      <button
        type="button"
        disabled={!value || busy}
        className={button + " !h-8 !text-xs"}
        title={
          value
            ? "Send playlist to a friend"
            : "Make this playlist public to share it"
        }
        onClick={() => useMessages.setState({ shareId: id })}
      >
        <LuShare2 size={14} />
        <UiText id="09ca55ca52d2" />
      </button>
    </div>
  );
}
export function DirectMessages() {
  const uiLabel = useUiLabel();

  const peer = useMessages((s) => s.peer),
    shareId = useMessages((s) => s.shareId),
    previewId = useMessages((s) => s.previewId),
    uid = useAuthStore((s) => s.user?.id);
  const [messages, setMessages] = useState<DirectMessage[]>([]),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [attaching, setAttaching] = useState(false),
    [playlists, setPlaylists] = useState<
      { id: string; title: string; isPublic: boolean }[]
    >([]),
    [friends, setFriends] = useState<Peer[]>([]),
    [shareError, setShareError] = useState(""),
    [shareBusy, setShareBusy] = useState(false),
    [preview, setPreview] = useState<(Embed & { tracks: Track[] }) | null>(
      null,
    ),
    [previewError, setPreviewError] = useState("");
  const end = useRef<HTMLDivElement>(null),
    loadRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    useMessages.setState({ peer: null, shareId: null, previewId: null });
    setMessages([]);
    setText("");
  }, [uid]);
  useEffect(() => {
    let live = true;
    setMessages([]);
    setText("");
    setError("");
    setAttaching(false);
    setBusy(false);
    if (!peer || !uid) return;
    let running = false;
    const load = async () => {
      if (running) return;
      running = true;
      try {
        const r = await socialRequest<{ messages: DirectMessage[] }>(
          `messages/${peer.id}`,
        );
        if (live) {
          setMessages(r.messages.slice(-35));
          setError("");
        }
      } catch (e) {
        if (live)
          setError(e instanceof Error ? e.message : "Could not load messages.");
      } finally {
        running = false;
      }
    };
    loadRef.current = load;
    void load();
    const timer = setInterval(() => isWindowVisible() && load(), 3000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [peer?.id, uid]);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.at(-1)?.id]);
  useEffect(() => {
    let live = true;
    setFriends([]);
    setShareError("");
    if (!shareId) return;
    void socialRequest<FriendLists>("friends")
      .then((r) => {
        if (live) setFriends(r.friends);
      })
      .catch((e) => {
        if (live) setShareError(e.message);
      });
    return () => {
      live = false;
    };
  }, [shareId, uid]);
  useEffect(() => {
    let live = true;
    setPlaylists([]);
    if (!attaching) return;
    void api
      .listPlaylists()
      .then((r) => {
        if (live) setPlaylists(r.items);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [attaching, uid]);
  useEffect(() => {
    let live = true;
    setPreview(null);
    setPreviewError("");
    if (!previewId) return;
    void socialRequest<Embed & { tracks: unknown[] }>(`playlists/${previewId}`)
      .then((r) => {
        if (live) setPreview({ ...r, tracks: r.tracks.map(toClientTrack) });
      })
      .catch((e) => {
        if (live) setPreviewError(e.message);
      });
    return () => {
      live = false;
    };
  }, [previewId, uid]);
  const send = async (playlistId?: string) => {
    if (!peer || busy) return;
    const owner = uid,
      recipient = peer.id;
    setBusy(true);
    setError("");
    try {
      await socialRequest(`messages/${recipient}`, "POST", {
        text: playlistId ? "" : text.trim(),
        playlistId,
        nonce: crypto.randomUUID(),
      });
      if (
        useAuthStore.getState().user?.id === owner &&
        useMessages.getState().peer?.id === recipient
      ) {
        setText("");
        setAttaching(false);
        await loadRef.current();
      }
    } catch (e) {
      if (
        useAuthStore.getState().user?.id === owner &&
        useMessages.getState().peer?.id === recipient
      )
        setError(e instanceof Error ? e.message : "Message could not be sent.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Dialog
        open={!!peer}
        onOpenChange={(next) => {
          if (!next) useMessages.setState({ peer: null });
        }}
        maxWidth={480}
        className="!p-0 !flex-col h-[600px] max-h-[85vh]"
      >
        <header className="flex items-center gap-3 p-5 border-b border-white/10">
          <UserAvatar user={peer} size={36} />
          <div className="min-w-0 flex-1">
            <strong className="block truncate">
              {peer?.displayName || peer?.username}
            </strong>
            <span className="text-[11px] text-text-tertiary">
              <UiText id="31a421b63e50" />
            </span>
          </div>
          <button
            className={button + " !p-2"}
            aria-label={uiLabel("Close messages")}
            onClick={() => useMessages.setState({ peer: null })}
          >
            <LuX size={18} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-3">
          {!messages.length && !error && (
            <div className="text-center text-text-tertiary py-12">
              <LuMessageCircle size={30} className="mx-auto mb-3" />
              <p className="text-sm">
                <UiText id="88f9155f3fd2" />
              </p>
            </div>
          )}
          {messages.map((m) => (
            <div
              key={m.id}
              className={
                "flex " + (m.senderId === uid ? "justify-end" : "justify-start")
              }
            >
              <div
                className={
                  "max-w-[92%] min-w-[120px] rounded-2xl p-3 " +
                  (m.playlist ? "w-full " : "") +
                  (m.senderId === uid ? "bg-white/10" : "bg-white/[.04]")
                }
              >
                {m.playlist && <PlaylistEmbed playlist={m.playlist} />}{" "}
                {m.text && (
                  <p className="m-0 text-sm whitespace-pre-wrap break-words">
                    {m.text}
                  </p>
                )}
                <div className="text-[9px] text-text-tertiary mt-2 text-right">
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>
        {attaching && (
          <div className="max-h-40 overflow-y-auto mx-4 p-2 rounded-xl bg-white/5">
            {playlists.length ? (
              playlists.map((p) => (
                <button
                  key={p.id}
                  disabled={!p.isPublic || busy}
                  className="flex w-full items-center gap-2 border-0 rounded-lg p-3 text-left text-xs bg-transparent text-text-primary hover:bg-white/10 cursor-pointer disabled:opacity-35"
                  onClick={() => void send(p.id)}
                >
                  {p.isPublic ? <LuListMusic /> : <LuLock />}
                  <span className="flex-1 truncate">{p.title}</span>
                  {!p.isPublic && (
                    <span>
                      <UiText id="237dfa0a21c8" />
                    </span>
                  )}
                </button>
              ))
            ) : (
              <p className="text-xs text-text-tertiary p-2">
                <UiText id="9b5ca90d3b04" />
              </p>
            )}
          </div>
        )}
        {error && (
          <p role="status" className="px-4 text-xs text-red-300">
            {error}
          </p>
        )}
        <form
          className="p-4 flex gap-2 border-t border-white/10"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) void send();
          }}
        >
          <button
            type="button"
            className={button + " !p-2"}
            title={uiLabel("Share a playlist")}
            aria-label={uiLabel("Share a playlist")}
            onClick={() => setAttaching((v) => !v)}
          >
            <LuListMusic size={18} />
          </button>
          <input
            aria-label={uiLabel("Message friend")}
            placeholder={uiLabel("Write a message…")}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={input}
          />
          <button
            className={button + " !p-3"}
            aria-label={uiLabel("Send message")}
            disabled={busy || !text.trim()}
          >
            <LuSend size={17} />
          </button>
        </form>
      </Dialog>
      <Dialog
        open={!!shareId}
        onOpenChange={(next) => {
          if (!next) useMessages.setState({ shareId: null });
        }}
        maxWidth={400}
        className="!flex-col"
      >
        <h2 className="text-lg font-semibold mt-0">
          <UiText id="db9b593035d2" />
        </h2>
        {shareError && <p className="text-sm text-red-300">{shareError}</p>}
        <div className="max-h-80 overflow-y-auto space-y-2">
          {friends.map((f) => (
            <button
              key={f.id}
              disabled={shareBusy}
              className="flex w-full gap-3 items-center rounded-xl border-0 bg-white/5 p-3 text-left text-text-primary cursor-pointer hover:bg-white/10 disabled:opacity-40"
              onClick={() => {
                if (!shareId || shareBusy) return;
                const owner = uid,
                  sentPlaylist = shareId;
                setShareBusy(true);
                void socialRequest(`messages/${f.id}`, "POST", {
                  playlistId: shareId,
                  nonce: crypto.randomUUID(),
                })
                  .then(() => {
                    if (
                      useAuthStore.getState().user?.id === owner &&
                      useMessages.getState().shareId === sentPlaylist
                    )
                      useMessages.setState({ shareId: null, peer: f });
                  })
                  .catch((e) => setShareError(e.message))
                  .finally(() => setShareBusy(false));
              }}
            >
              <UserAvatar user={f} size={32} />
              <span className="truncate text-sm">
                {f.displayName || f.username}
              </span>
              <LuSend className="ml-auto" size={15} />
            </button>
          ))}
          {!friends.length && !shareError && (
            <p className="text-sm text-text-tertiary">
              <UiText id="cd18f1e992ed" />
            </p>
          )}
        </div>
        <button
          className={button + " mt-4"}
          onClick={() => useMessages.setState({ shareId: null })}
        >
          <UiText id="bbfa773e5a63" />
        </button>
      </Dialog>
      <Dialog
        open={!!previewId}
        onOpenChange={(next) => {
          if (!next) useMessages.setState({ previewId: null });
        }}
        maxWidth={560}
        className="!flex-col max-h-[85vh]"
      >
        <div className="flex items-center gap-3">
          <Covers urls={preview?.coverUrls} />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl truncate font-semibold m-0">
              {preview?.title || uiLabel("Shared playlist")}
            </h2>
            <p className="text-xs text-text-tertiary">
              {preview?.ownerName} {preview && `· ${preview.trackCount} tracks`}
            </p>
          </div>
          <button
            className={button + " !p-2"}
            aria-label={uiLabel("Close playlist")}
            onClick={() => useMessages.setState({ previewId: null })}
          >
            <LuX />
          </button>
        </div>
        {previewError ? (
          <p className="text-sm text-text-tertiary">{previewError}</p>
        ) : preview ? (
          <>
            <button
              className={button + " !bg-white !text-black mt-4 self-start"}
              disabled={!preview.tracks.length}
              onClick={() => {
                playerEngine.clearQueue();
                playerEngine.playTrack(
                  preview.tracks[0],
                  preview.tracks,
                  `shared-playlist:${preview.id}`,
                  preview.coverUrls?.[0] || "",
                );
              }}
            >
              <LuPlay size={16} />
              <UiText id="ebb2ffded13a" />
            </button>
            <div className="mt-4 min-h-0 overflow-y-auto max-h-[50vh]">
              {preview.tracks.map((track, i) => (
                <button
                  key={track.id + ":" + i}
                  className="w-full flex items-center gap-3 rounded-xl bg-transparent border-0 text-left text-text-primary p-3 cursor-pointer hover:bg-white/5"
                  onClick={() =>
                    playerEngine.playTrack(
                      track,
                      preview.tracks,
                      `shared-playlist:${preview.id}`,
                      preview.coverUrls?.[0] || "",
                    )
                  }
                >
                  <span className="text-xs text-text-tertiary w-4">
                    {i + 1}
                  </span>
                  {track.coverUrl && (
                    <img
                      src={track.coverUrl}
                      alt=""
                      className="w-9 h-9 rounded-md object-cover"
                    />
                  )}
                  <span className="min-w-0">
                    <strong className="block truncate text-sm">
                      {track.title}
                    </strong>
                    <span className="block truncate text-xs text-text-tertiary">
                      {track.artists}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="text-xs text-text-tertiary">
            <UiText id="0f0b75a8b6f0" />
          </p>
        )}
      </Dialog>
    </>
  );
}
