import { create } from "zustand";
import { getAuthSession, getValidAccessToken } from "@/shared/api/auth-session";
import { getApiBaseUrl } from "@/shared/api/baseUrl";
import { usePlayerStore } from "@/features/player/store/playerStore";
import { thisDevicePlayer } from "@/features/player/engine/playerEngine";
import type { Track } from "@/shared/types";
import { isWindowVisible } from "@/shared/utils/windowVisibility";
export interface Peer {
  id: string;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
}
export interface Room {
  id: string;
  name: string;
  ownerId: string;
  capacity: number;
  isPrivate: boolean;
  code?: string;
  members: Peer[];
  playback?: { track: Track | null; status: string; positionMs: number };
  playbackAt?: number;
}
export interface Message {
  id: number;
  text: string;
  createdAt: number;
  user: Peer;
}
export interface FriendLists {
  friends: Peer[];
  incoming: Peer[];
  outgoing: Peer[];
}
export const useSocial = create<{
  room: Room | null;
  rooms: Room[];
  messages: Message[];
  chatOpen: boolean;
  error: string | null;
}>(() => ({
  room: null,
  rooms: [],
  messages: [],
  chatOpen: false,
  error: null,
}));
export async function socialRequest<T>(
  path: string,
  method = "GET",
  data?: unknown,
): Promise<T> {
  const access = await getValidAccessToken();
  if (!access) throw Error("Sign in to use friends and rooms.");
  const r = await fetch(getApiBaseUrl() + "/v1/social/" + path, {
    method,
    headers: {
      authorization: "Bearer " + access,
      "content-type": "application/json",
    },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    signal: AbortSignal.timeout(15000),
  });
  if (r.status === 204) return undefined as T;
  const value = await r.json();
  if (!r.ok)
    throw Object.assign(Error(value.message || "Could not connect."), {
      status: r.status,
    });
  return value;
}
// One account can be open on several devices, but only the one that entered the
// room plays it. The others would answer for the host with their own idle player.
const ROOM_DEVICE_KEY = "feel_room_joined_here";
export const joinedHere = (room: Pick<Room, "id"> | null) =>
  room !== null && localStorage.getItem(ROOM_DEVICE_KEY) === room.id;
export const listenHere = (room: Pick<Room, "id">) =>
  localStorage.setItem(ROOM_DEVICE_KEY, room.id);
export async function enterRoom(
  data:
    | { name: string; capacity: number; isPrivate: boolean }
    | { code: string }
    | { id: string },
) {
  const owner = getAuthSession()?.user.id;
  const room = await socialRequest<Room>(
    "rooms" + ("name" in data ? "" : "/join"),
    "POST",
    data,
  );
  if (getAuthSession()?.user.id !== owner) return;
  listenHere(room);
  useSocial.setState({ room, messages: [], error: null });
  refreshRooms();
}
export async function leaveRoom() {
  const room = useSocial.getState().room;
  if (!room) return;
  await socialRequest(`rooms/${room.id}/leave`, "POST", {});
  localStorage.removeItem(ROOM_DEVICE_KEY);
  if (useSocial.getState().room?.id === room.id)
    useSocial.setState({ room: null, messages: [], chatOpen: false });
}
export async function sendMessage(text: string) {
  const room = useSocial.getState().room;
  if (!room) throw Error("Join a room first.");
  await socialRequest(`rooms/${room.id}/messages`, "POST", {
    text,
    nonce: crypto.randomUUID(),
  });
}
const ROOM_MS = 3_000;
/** outside a room nothing here is urgent unless the rooms are on screen */
const IDLE_MS = 60_000;
let watchers = 0;
let refreshRooms = () => {};
/** keeps the room list fresh for as long as it is on screen */
export function watchRooms(): () => void {
  watchers++;
  refreshRooms();
  return () => {
    watchers--;
  };
}
let started = false;
export function startSocial() {
  if (started) return;
  started = true;
  let owner: string | undefined,
    lastRoom: string | undefined,
    syncedTrack: string | undefined;
  let timer: ReturnType<typeof setTimeout> | null = null,
    running = false,
    again = false;
  const run = async () => {
    if (running) {
      again = true;
      return;
    }
    if (timer) clearTimeout(timer);
    running = true;
    again = false;
    try {
      const uid = getAuthSession()?.user.id;
      if (uid !== owner) {
        owner = uid;
        lastRoom = undefined;
        syncedTrack = undefined;
        useSocial.setState({
          room: null,
          rooms: [],
          messages: [],
          chatOpen: false,
          error: null,
        });
      }
      if (!uid) return;
      const valid = () => getAuthSession()?.user.id === uid;
      const list = await socialRequest<{ current: Room | null; rooms: Room[] }>(
        "rooms",
      );
      if (!valid()) return;
      if (lastRoom !== list.current?.id) {
        lastRoom = list.current?.id;
        syncedTrack = undefined;
        useSocial.setState({ messages: [] });
      }
      useSocial.setState({
        room: list.current,
        rooms: list.rooms,
        error: null,
      });
      const room = list.current;
      if (!room) return;
      const updated = await socialRequest<Room>(
        `rooms/${room.id}/heartbeat`,
        "POST",
        {},
      );
      if (!valid() || useSocial.getState().room?.id !== room.id) return;
      useSocial.setState({ room: updated });
      if (!joinedHere(room)) {
        // another device of this account is the one listening
      } else if (room.ownerId === uid) {
        const state = usePlayerStore.getState();
        if (!/^(local[:_-]|feel-local:)/.test(state.currentTrack?.id || ""))
          await socialRequest(`rooms/${room.id}/playback`, "PUT", {
            track: state.currentTrack,
            status: state.status,
            positionMs: state.positionMs,
          });
      } else if (
        updated.playback?.track &&
        updated.playbackAt &&
        Date.now() - updated.playbackAt < 20000
      ) {
        const remote = updated.playback,
          track = remote.track!,
          local = usePlayerStore.getState();
        const position = Math.min(
          track.durationMs || Infinity,
          remote.positionMs +
            (remote.status === "playing"
              ? Math.max(0, Date.now() - updated.playbackAt)
              : 0),
        );
        if (track.id !== local.currentTrack?.id || syncedTrack !== track.id) {
          syncedTrack = track.id;
          thisDevicePlayer.playTrack(track, [track], `room:${room.id}`);
          if (position > 1500) thisDevicePlayer.seek(position);
        } else if (
          local.status !== "loading" &&
          Math.abs(local.positionMs - position) > 2500
        )
          thisDevicePlayer.seek(position);
        if (
          remote.status === "paused" &&
          usePlayerStore.getState().status !== "paused"
        )
          thisDevicePlayer.pause();
        if (
          remote.status === "playing" &&
          usePlayerStore.getState().status === "paused"
        )
          thisDevicePlayer.resume();
      }
      const messages = useSocial.getState().messages,
        after = messages.at(-1)?.id || 0;
      const response = await socialRequest<{ messages: Message[] }>(
        `rooms/${room.id}/messages?after=${after}`,
      );
      if (!valid() || useSocial.getState().room?.id !== room.id) return;
      if (response.messages.length)
        useSocial.setState((s) => ({
          messages: [
            ...s.messages,
            ...response.messages.filter(
              (m) => !s.messages.some((old) => old.id === m.id),
            ),
          ].slice(-200),
        }));
    } catch (error) {
      useSocial.setState({
        error:
          error instanceof Error ? error.message : "Connection interrupted.",
      });
    } finally {
      running = false;
      const quick =
        useSocial.getState().room || (watchers > 0 && isWindowVisible());
      timer = setTimeout(run, again ? 0 : quick ? ROOM_MS : IDLE_MS);
    }
  };
  refreshRooms = () => void run();
  window.addEventListener("auth:changed", refreshRooms);
  void run();
}
