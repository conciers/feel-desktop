import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { useMessages } from "./DirectMessages";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LuGlobe,
  LuUsers,
  LuPlus,
  LuLogIn,
  LuLock,
  LuMessageCircle,
  LuCopy,
  LuLogOut,
  LuX,
  LuSend,
} from "react-icons/lu";
import { useAuthStore } from "@/features/auth/store/authStore";
import { api } from "@/shared/api";
import Dialog from "@/shared/ui/Dialog";
import { UserAvatar } from "@/shared/ui/UserAvatar";
import { showToast } from "@/shared/ui";
import { isWindowVisible } from "@/shared/utils/windowVisibility";
import {
  useSocial,
  watchRooms,
  socialRequest,
  enterRoom,
  joinedHere,
  leaveRoom,
  listenHere,
  sendMessage,
  type FriendLists,
  type Peer,
} from "./social";
const control =
  "rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-text-primary outline-none focus:border-white/30 transition-colors";
const action =
  "rounded-full border-0 bg-white/10 px-4 py-2 text-sm text-text-primary cursor-pointer hover:bg-white/20 active:scale-95 transition-all";
async function attempt(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    showToast(e instanceof Error ? e.message : "Try again.", "info");
  }
}
export default function SocialPage() {
  const uiLabel = useUiLabel();

  const room = useSocial((s) => s.room),
    rooms = useSocial((s) => s.rooms),
    error = useSocial((s) => s.error),
    uid = useAuthStore((s) => s.user?.id);
  const [tab, setTab] = useState<keyof FriendLists>("friends"),
    [friends, setFriends] = useState<FriendLists>({
      friends: [],
      incoming: [],
      outgoing: [],
    });
  const [find, setFind] = useState(""),
    [results, setResults] = useState<Peer[]>([]),
    [friendError, setFriendError] = useState("");
  const [creating, setCreating] = useState(false),
    [joining, setJoining] = useState(false),
    [name, setName] = useState(""),
    [code, setCode] = useState(""),
    [capacity, setCapacity] = useState(7),
    [privateRoom, setPrivateRoom] = useState(true),
    [busy, setBusy] = useState(false);
  const refresh = async () => {
    const v = await socialRequest<FriendLists>("friends");
    if (useAuthStore.getState().user?.id === uid) {
      setFriends(v);
      setFriendError("");
    }
  };
  useEffect(() => watchRooms(), []);
  useEffect(() => {
    let live = true;
    const load = () => {
      void socialRequest<FriendLists>("friends")
        .then((v) => {
          if (live) {
            setFriends(v);
            setFriendError("");
          }
        })
        .catch((e) => {
          if (live) setFriendError(e.message);
        });
    };
    load();
    const timer = setInterval(() => isWindowVisible() && load(), 8000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [uid]);
  useEffect(() => {
    let live = true;
    setResults([]);
    if (find.trim().length < 2) return;
    const timer = setTimeout(() => {
      void api
        .searchUsers(find.trim())
        .then((v) => {
          if (live) setResults(v.filter((p) => p.id !== uid));
        })
        .catch((e) => {
          if (live) setFriendError(e.message);
        });
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [find, uid]);
  const roomAction = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setCreating(false);
      setJoining(false);
      setName("");
      setCode("");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Try again.", "info");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="h-full overflow-y-auto pt-(--page-inset-top) pb-(--page-inset-bottom) px-6 sm:px-8">
      <div className="max-w-6xl mx-auto py-6 space-y-10">
        <section>
          <div className="flex items-center flex-wrap gap-3 mb-4">
            <h1 className="text-2xl font-semibold m-0">
              <UiText id="3a28d6f078fd" />
            </h1>
            <button
              className={action}
              onClick={() => {
                setJoining(!joining);
                setCreating(false);
              }}
              aria-label={uiLabel("Join room")}
            >
              <LuLogIn />
            </button>
            <button
              className={action}
              onClick={() => {
                setCreating(!creating);
                setJoining(false);
              }}
              aria-label={uiLabel("Create room")}
            >
              <LuPlus />
            </button>
            {room && (
              <button
                className={action}
                onClick={() => useSocial.setState({ chatOpen: true })}
              >
                <LuMessageCircle className="inline mr-2" />
                <UiText id="2ced57f12591" />
              </button>
            )}
          </div>
          <AnimatePresence mode="wait">
            {creating && (
              <motion.form
                key="create"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="flex flex-wrap items-center gap-3 mb-5 overflow-hidden"
                onSubmit={(e) => {
                  e.preventDefault();
                  void roomAction(() =>
                    enterRoom({ name, capacity, isPrivate: privateRoom }),
                  );
                }}
              >
                <input
                  required
                  maxLength={60}
                  className={control}
                  placeholder={uiLabel("Room name")}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <label className="text-sm text-text-secondary flex items-center gap-2">
                  <LuUsers />
                  <input
                    aria-label={uiLabel("Room capacity")}
                    type="number"
                    min={2}
                    max={20}
                    className={control + " w-20"}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                  />
                </label>
                <button
                  type="button"
                  className={action}
                  aria-pressed={privateRoom}
                  onClick={() => setPrivateRoom(!privateRoom)}
                >
                  <LuLock className="inline mr-2" />
                  {privateRoom ? uiLabel("Private") : uiLabel("Public")}
                </button>
                <button
                  disabled={busy || !!room}
                  className={
                    action + " !bg-white !text-black disabled:opacity-40"
                  }
                >
                  {busy ? uiLabel("Creating…") : uiLabel("Create room")}
                </button>
              </motion.form>
            )}
            {joining && (
              <motion.form
                key="join"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="flex gap-3 mb-5 overflow-hidden"
                onSubmit={(e) => {
                  e.preventDefault();
                  void roomAction(() => enterRoom({ code }));
                }}
              >
                <input
                  required
                  className={control}
                  maxLength={32}
                  placeholder={uiLabel("Enter code to join")}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
                <button
                  disabled={busy || !!room}
                  className={
                    action + " !bg-white !text-black disabled:opacity-40"
                  }
                >
                  <UiText id="e0d73143de80" />
                </button>
              </motion.form>
            )}
          </AnimatePresence>
          {error && (
            <p role="status" className="text-xs text-amber-200">
              {error}
            </p>
          )}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            {[...(room ? [room] : []), ...rooms].map((r) => (
              <motion.button
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.98 }}
                key={r.id}
                disabled={busy || (!!room && room.id !== r.id)}
                onClick={() =>
                  r.id === room?.id
                    ? useSocial.setState({ chatOpen: true })
                    : void roomAction(() => enterRoom({ id: r.id }))
                }
                className="relative isolate overflow-hidden rounded-2xl border border-white/10 bg-white/5 h-28 p-4 text-left text-white cursor-pointer disabled:opacity-50"
              >
                <div className="absolute inset-0 -z-10 bg-gradient-to-br from-white/10 via-black/30 to-black/80" />
                {r.members[0]?.avatarUrl && (
                  <img
                    src={r.members[0].avatarUrl}
                    alt=""
                    className="absolute inset-0 w-full h-full object-cover -z-20 opacity-25 blur-sm"
                  />
                )}
                <div className="flex items-center gap-2">
                  <UserAvatar user={r.members[0] || null} size={26} />
                  <span className="font-semibold truncate">{r.name}</span>
                  {r.isPrivate && <LuLock size={12} />}
                </div>
                <div className="absolute bottom-4 inset-x-4 flex justify-between items-center text-xs text-white/60">
                  <span>
                    {r.id === room?.id
                      ? uiLabel("You are here")
                      : uiLabel("Join room")}
                  </span>
                  <span>
                    <LuUsers className="inline mr-1" />
                    {r.members.length}/{r.capacity}
                  </span>
                </div>
              </motion.button>
            ))}
          </div>
          {!room && !rooms.length && (
            <div className="rounded-2xl border border-white/5 p-8 text-center text-text-tertiary">
              <LuGlobe size={28} className="mx-auto mb-3" />
              <UiText id="8de9d23ea911" />
            </div>
          )}
          {room && (
            <div className="flex flex-wrap items-center gap-3 mt-4 text-xs text-text-secondary [&>button]:whitespace-nowrap">
              <button
                className={action}
                onClick={() =>
                  void attempt(() =>
                    navigator.clipboard.writeText(room.code || ""),
                  )
                }
              >
                <LuCopy className="inline mr-2" />
                <UiText id="26ed37390472" />
              </button>
              <span>
                {!joinedHere(room)
                  ? uiLabel("Playing on your other device.")
                  : room.ownerId === uid
                    ? uiLabel(
                        "You host this room. Your music plays for everyone.",
                      )
                    : uiLabel("Listening with the host.")}
              </span>
              {!joinedHere(room) && (
                <button
                  className={action}
                  onClick={() => {
                    listenHere(room);
                    useSocial.setState({ room: { ...room } });
                  }}
                >
                  {uiLabel("Listen here")}
                </button>
              )}
              <button
                className={action + " ml-auto"}
                onClick={() => void attempt(leaveRoom)}
              >
                <LuLogOut className="inline mr-2" />
                {room.ownerId === uid
                  ? uiLabel("Close room")
                  : uiLabel("Leave")}
              </button>
            </div>
          )}
        </section>
        <section>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div
              className="flex gap-4"
              role="tablist"
              aria-label={uiLabel("Friend requests")}
            >
              {(["friends", "incoming", "outgoing"] as const).map((t) => (
                <button
                  role="tab"
                  aria-selected={tab === t}
                  key={t}
                  onClick={() => setTab(t)}
                  className={
                    "bg-transparent border-0 p-0 text-xl font-semibold cursor-pointer transition-colors " +
                    (tab === t ? "text-text-primary" : "text-text-tertiary")
                  }
                >
                  {t[0].toUpperCase() + t.slice(1)}
                  {friends[t].length > 0 && (
                    <span className="ml-1 text-xs">{friends[t].length}</span>
                  )}
                </button>
              ))}
            </div>
            <input
              aria-label={uiLabel("Find friends")}
              className={control}
              placeholder={uiLabel("Find a username…")}
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
            <button
              className={action}
              disabled={find.trim().length < 2}
              onClick={() =>
                void attempt(async () => {
                  await socialRequest("friends", "POST", { user: find.trim() });
                  await refresh();
                  setFind("");
                })
              }
            >
              <UiText id="e0a731d84f24" />
            </button>
          </div>
          {friendError && (
            <p className="text-xs text-amber-200">{friendError}</p>
          )}
          <div className="grid gap-3 mt-5">
            {(find.trim().length >= 2 ? results : friends[tab]).map((p) => (
              <div
                key={p.id}
                className="flex gap-3 items-center rounded-2xl bg-white/5 p-4"
              >
                <UserAvatar user={p} size={44} />
                <div className="min-w-0 flex-1">
                  <strong className="block text-sm truncate">
                    {p.displayName || p.username}
                  </strong>
                  <span className="text-xs text-text-tertiary">
                    @{p.username}
                  </span>
                </div>
                {find.trim().length >= 2 ? (
                  <button
                    className={action}
                    disabled={Object.values(friends)
                      .flat()
                      .some((f) => f.id === p.id)}
                    onClick={() =>
                      void attempt(async () => {
                        await socialRequest("friends", "POST", { user: p.id });
                        await refresh();
                      })
                    }
                  >
                    {Object.values(friends)
                      .flat()
                      .some((f) => f.id === p.id)
                      ? uiLabel("Added")
                      : uiLabel("Add friend")}
                  </button>
                ) : (
                  <>
                    {tab === "friends" && (
                      <button
                        className={action}
                        onClick={() => useMessages.setState({ peer: p })}
                      >
                        <LuMessageCircle className="inline mr-2" />
                        <UiText id="68f4145fee7d" />
                      </button>
                    )}
                    {tab === "incoming" && (
                      <button
                        className={action + " !bg-white !text-black"}
                        onClick={() =>
                          void attempt(async () => {
                            await socialRequest(`friends/${p.id}`, "PATCH", {});
                            await refresh();
                          })
                        }
                      >
                        <UiText id="bb54db510a92" />
                      </button>
                    )}
                    <button
                      className={action}
                      onClick={() =>
                        void attempt(async () => {
                          await socialRequest(`friends/${p.id}`, "DELETE");
                          await refresh();
                        })
                      }
                    >
                      {tab === "friends"
                        ? uiLabel("Remove")
                        : tab === "incoming"
                          ? uiLabel("Decline")
                          : uiLabel("Cancel")}
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
          {!find.trim() && !friends[tab].length && (
            <div className="text-center py-16 text-text-tertiary">
              <LuUsers size={34} className="mx-auto mb-4" />
              <p className="text-text-primary font-semibold mb-1">
                {tab === "friends"
                  ? uiLabel("You have no friends yet")
                  : `No ${tab} requests`}
              </p>
              <p className="text-sm">
                <UiText id="a51e7a79f0f6" />
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
export function RoomBar() {
  const uiLabel = useUiLabel();

  const room = useSocial((s) => s.room),
    error = useSocial((s) => s.error);
  if (!room) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="absolute bottom-full mb-1 inset-x-0 h-8 flex items-center gap-2 rounded-xl bg-emerald-500/90 backdrop-blur-xl px-4 text-xs text-black shadow-lg"
    >
      <LuUsers size={14} />
      <strong className="truncate">{room.name}</strong>
      <span className="opacity-70">
        {room.members.length}/{room.capacity}
      </span>
      {error && (
        <span className="truncate">
          <UiText id="8a8b956178c8" />
        </span>
      )}
      <button
        onClick={() => useSocial.setState({ chatOpen: true })}
        className="ml-auto border-0 bg-black/10 rounded-full px-3 py-1 cursor-pointer text-black"
      >
        <LuMessageCircle className="inline mr-1" />
        <UiText id="2ced57f12591" />
      </button>
      <button
        aria-label={uiLabel("Leave room")}
        onClick={() => void attempt(leaveRoom)}
        className="border-0 bg-transparent p-1 cursor-pointer text-black"
      >
        <LuLogOut size={14} />
      </button>
    </motion.div>
  );
}
export function RoomChat() {
  const uiLabel = useUiLabel();

  const room = useSocial((s) => s.room),
    open = useSocial((s) => s.chatOpen),
    messages = useSocial((s) => s.messages),
    error = useSocial((s) => s.error),
    uid = useAuthStore((s) => s.user?.id);
  const [text, setText] = useState(""),
    [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, open]);
  return (
    <Dialog
      open={!!room && open}
      onOpenChange={(chatOpen) => useSocial.setState({ chatOpen })}
      maxWidth={460}
      className="!p-0 h-[560px] max-h-[80vh] !flex-col"
    >
      <div className="p-5 border-b border-white/10 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <strong className="block truncate">{room?.name}</strong>
          <span className="text-xs text-text-secondary">
            {room?.members.length}
            <UiText id="c20dc76d9e3b" />
          </span>
        </div>
        <button
          className={action}
          onClick={() => useSocial.setState({ chatOpen: false })}
          aria-label={uiLabel("Close chat")}
        >
          <LuX />
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        {!messages.length && (
          <p className="text-center text-text-tertiary text-sm py-8">
            <UiText id="d2b2c43d66d8" />
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={
              "flex gap-2 " + (m.user.id === uid ? "flex-row-reverse" : "")
            }
          >
            <UserAvatar user={m.user} size={28} />
            <div
              className={
                "max-w-[80%] rounded-2xl p-3 " +
                (m.user.id === uid ? "bg-emerald-400/15" : "bg-white/5")
              }
            >
              <div className="text-[10px] text-text-tertiary mb-1">
                {m.user.displayName || m.user.username} ·{" "}
                {new Date(m.createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </div>
              <p className="text-sm m-0 whitespace-pre-wrap break-words">
                {m.text}
              </p>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {error && (
        <p role="status" className="px-4 text-xs text-amber-200">
          {error}
        </p>
      )}
      <form
        className="p-4 border-t border-white/10 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || sending) return;
          setSending(true);
          void attempt(async () => {
            await sendMessage(text.trim());
            setText("");
          }).finally(() => setSending(false));
        }}
      >
        <input
          aria-label={uiLabel("Message room")}
          placeholder={uiLabel("Message your room…")}
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={control + " flex-1 min-w-0"}
        />
        <button
          disabled={sending || !text.trim()}
          aria-label={uiLabel("Send message")}
          className={action + " disabled:opacity-40"}
        >
          <LuSend />
        </button>
      </form>
    </Dialog>
  );
}
