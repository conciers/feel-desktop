import { api, getAuthSession, setAuthSession } from "@/shared/api";
import { getValidAccessToken } from "@/shared/api/auth-session";
import { getApiBaseUrl } from "@/shared/api/baseUrl";
import { useAuthStore } from "@/features/auth/store/authStore";
import {
  isWindowVisible,
  onWindowVisibilityChange,
} from "@/shared/utils/windowVisibility";
import { connectOptions, desktopConnect } from "./desktopConnect";
import { NOTE, isNote, type Reported } from "./notes";
import {
  closeLinks,
  describeLink,
  receiveLink,
  startLink,
  wakeLinks,
} from "./link";
import { linkHost } from "./linkHost";
import { sharedSettings } from "./sharedSettings";
import {
  describeYoutube,
  onYoutubeChanged,
  receiveYoutube,
  type YoutubeNote,
} from "./youtubeHandover";

/**
 * Keeps the account the same on every device. Playlists, likes and the profile
 * live on the server, but nobody told the other devices to look again. Every
 * device reports what it plays every few seconds anyway, so it adds what
 * changed to that report, as entries at the end of the queue that no player
 * ever shows.
 */
/** the server takes 8000 characters per entry */
const MOST_CHARS = 7_000;
const POLL_MS = 12_000;
const HIDDEN_POLL_MS = 60_000;

interface MainNote {
  library: number;
  profile: number;
  youtube?: YoutubeNote;
}

export interface NoteTrack {
  id: string;
  title: string;
  artists: { name: string }[];
  durationMs: number;
  cover: { url: string; note: string };
}

const startedAt = Date.now();
let lead = 0;
let newest = 0;

/** never older than anything the other devices have said */
export function stamp(): number {
  newest = Math.max(newest + 1, Date.now() - lead);
  return newest;
}

function write(name: string, note: unknown): NoteTrack | null {
  if (!note) return null;
  const text = JSON.stringify(note);
  if (text.length > MOST_CHARS) return null;
  return {
    id: NOTE + name,
    title: "Feel",
    artists: [{ name: "Feel" }],
    durationMs: 0,
    cover: { url: "", note: text },
  };
}

function read(device: Reported): Map<string, any> {
  const notes = new Map<string, any>();
  for (const track of device.state?.queue ?? []) {
    if (!isNote(track)) continue;
    try {
      notes.set(track.id.slice(NOTE.length), JSON.parse(track.cover.note));
    } catch {
      // from another version of Feel
    }
  }
  return notes;
}

const changedAt = { library: 0, profile: 0 };
const seen = new Map<string, { library: number; profile: number }>();
/** set while this module changes something, that is no news for the others */
let quiet = false;
let ownChanges = 0;
const lastRound = new Map<string, string>();
let rounds = 0;

function refreshLibrary(): void {
  quiet = true;
  window.dispatchEvent(new Event("library:changed"));
  quiet = false;
}

async function refreshProfile(): Promise<void> {
  const user = await api.getMe();
  const session = getAuthSession();
  if (session?.user?.id !== user.id) return;
  if (JSON.stringify(useAuthStore.getState().user) === JSON.stringify(user))
    return;
  quiet = true;
  setAuthSession({ ...session, user });
  useAuthStore.setState({ user });
  quiet = false;
}

/** what this device tells the others */
export async function writeNotes(): Promise<NoteTrack[]> {
  const owner = getAuthSession()?.user?.id;
  if (!owner) return [];
  const main: MainNote = {
    ...changedAt,
    youtube: await describeYoutube(owner, desktopConnect.id, stamp),
  };
  const settings = sharedSettings.describe(owner, stamp, MOST_CHARS - 60);
  return [
    write("main", main),
    write("link", describeLink()),
    ...settings.map(({ name, ...note }) => write(name, note)),
  ].filter((note) => note !== null);
}

/** what the other devices of this account have told */
export async function readNotes(devices: Reported[]): Promise<void> {
  desktopConnect.meet(devices);
  const owner = getAuthSession()?.user?.id;
  if (!owner) return;
  let library = false;
  let profile = false;
  const youtube = new Map<string, YoutubeNote>();
  for (const device of devices) {
    if (device.id === desktopConnect.id) continue;
    const notes = read(device);
    receiveLink(device.id, notes.get("link"), device.ageMs ?? 0);
    notes.delete("link");
    const main = notes.get("main") as MainNote | undefined;
    if (!main) continue;
    notes.delete("main");
    const before = seen.get(device.id) ?? {
      library: startedAt - lead,
      profile: startedAt - lead,
    };
    library ||= main.library > before.library;
    profile ||= main.profile > before.profile;
    seen.set(device.id, { library: main.library, profile: main.profile });
    newest = Math.max(newest, main.library, main.profile);
    if (main.youtube) {
      newest = Math.max(newest, main.youtube.at);
      youtube.set(device.id, main.youtube);
    }
    for (const [name, note] of notes) {
      newest = Math.max(newest, Number(note.at) || 0);
      sharedSettings.receive(owner, name, note, stamp);
    }
  }
  if (library) refreshLibrary();
  if (profile) await refreshProfile().catch(() => {});
  if (await receiveYoutube(owner, desktopConnect.id, youtube, stamp))
    desktopConnect.nudge();
}

async function pollDevices(): Promise<void> {
  const token = await getValidAccessToken();
  if (!token) return;
  const response = await fetch(`${getApiBaseUrl()}/v1/connect/devices`, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return;
  const { devices } = (await response.json()) as { devices: Reported[] };
  await readNotes(devices);
}

const SAVED = ["albums", "artists", "playlists"] as const;
/** what changes rarely is only asked for in every fourth round */
const SAVED_EVERY = 4;

/**
 * For changes nobody told about: from a device that is closed again, or has an
 * older Feel. Only asks for enough to notice them.
 */
export async function lookAround(everything: boolean): Promise<void> {
  const owner = getAuthSession()?.user?.id;
  if (!owner) return;
  const changes = ownChanges;
  const parts: [string, Promise<unknown>][] = [
    [
      "own",
      api
        .listPlaylists()
        .then(({ items }) =>
          items.map((list) => [list.id, list.revision, list.updatedAt]),
        ),
    ],
    [
      "liked",
      api
        .listLikedTracks(100)
        .then(({ items }) => items.map(({ track }) => track.id)),
    ],
  ];
  parts.push(["profile", refreshProfile()]);
  if (everything) {
    for (const type of SAVED)
      parts.push([type, api.listSavedCollections(type)]);
  }
  const found = await Promise.all(parts.map(([, answer]) => answer));
  if (changes !== ownChanges || getAuthSession()?.user?.id !== owner) return;
  let changed = false;
  parts.forEach(([name], index) => {
    const now = JSON.stringify([owner, found[index]]);
    const before = lastRound.get(name);
    changed ||= before !== undefined && before !== now;
    lastRound.set(name, now);
  });
  if (changed) refreshLibrary();
}

let started = false;

/** `poll` when nothing else in the app asks for the devices already */
export function startAccountSync({
  poll,
  roundMs,
}: {
  poll: boolean;
  roundMs: number;
}): void {
  if (started) return;
  started = true;
  connectOptions.notes = writeNotes;
  startLink(linkHost());
  let owner = getAuthSession()?.user?.id;
  window.addEventListener("auth:changed", () => {
    const next = getAuthSession()?.user?.id;
    if (next !== owner) closeLinks();
    owner = next;
  });
  onWindowVisibilityChange((visible) => visible && wakeLinks());
  connectOptions.onLead = (next) => (lead = next);

  const tell = (what: keyof typeof changedAt) => {
    if (quiet || !getAuthSession()) return;
    changedAt[what] = stamp();
    desktopConnect.nudge();
  };
  window.addEventListener("library:changed", () => {
    if (quiet) return;
    ownChanges += 1;
    lastRound.clear();
    tell("library");
  });
  useAuthStore.subscribe((state, previous) => {
    if (
      state.user !== previous.user &&
      state.user?.id === previous.user?.id &&
      JSON.stringify(state.user) !== JSON.stringify(previous.user)
    )
      tell("profile");
  });
  sharedSettings.onChange(() => desktopConnect.nudge());
  onYoutubeChanged(() => desktopConnect.nudge());

  const every = (ms: () => number, work: () => Promise<void>) => {
    let timer: ReturnType<typeof setTimeout>;
    let running = false;
    const run = async () => {
      if (running) return;
      running = true;
      clearTimeout(timer);
      // offline or the server is away, the next one tries again
      await work().catch(() => {});
      running = false;
      timer = setTimeout(() => void run(), ms());
    };
    timer = setTimeout(() => void run(), Math.min(4_000, ms()));
    const again = () => {
      rounds = 0;
      void run();
    };
    onWindowVisibilityChange((visible) => visible && again());
    window.addEventListener("online", again);
  };
  every(
    () => roundMs,
    async () => {
      if (!isWindowVisible()) return;
      await lookAround(rounds % SAVED_EVERY === 0);
      rounds += 1;
    },
  );
  if (poll)
    every(() => (isWindowVisible() ? POLL_MS : HIDDEN_POLL_MS), pollDevices);
}
