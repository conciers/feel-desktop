import {
  adoptYoutubeSession,
  dropYoutubeSession,
  getYoutubeAuthTokens,
  getYoutubePageId,
  getYoutubeSessionKey,
  onYoutubeAuthChanged,
  sharesYoutubeSignIn,
  type YoutubeAuthTokens,
} from "@/shared/youtube";

/**
 * Signed in to YouTube on one device means signed in on all of them. The
 * sign-in goes through Feel's server, but locked with a key only the receiving
 * device has. That key never leaves its memory and is new with every start.
 */
export interface YoutubeNote {
  /** when somebody signed in or out here */
  at: number;
  on: boolean;
  /** this device's public key */
  key: string;
  /** the sign-in for each device that does not have it yet */
  locked?: Record<string, string>;
}

const MOST_DEVICES = 5;
const CURVE = { name: "ECDH", namedCurve: "P-256" } as const;

const toText = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const toBytes = (text: string) =>
  Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

let pair: Promise<CryptoKeyPair> | null = null;
const ownPair = () =>
  (pair ??= crypto.subtle.generateKey(CURVE, false, ["deriveKey"]));

async function lockWith(theirKey: string): Promise<CryptoKey> {
  const theirs = await crypto.subtle.importKey(
    "raw",
    toBytes(theirKey),
    CURVE,
    false,
    [],
  );
  return crypto.subtle.deriveKey(
    { name: "ECDH", public: theirs },
    (await ownPair()).privateKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** nobody can pass a sign-in on as if it was meant for another device */
const route = (from: string, to: string) =>
  new TextEncoder().encode(`${from}>${to}`);

async function lock(
  text: string,
  theirKey: string,
  from: string,
  to: string,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: route(from, to) },
    await lockWith(theirKey),
    new TextEncoder().encode(text),
  );
  return `${toText(iv)}.${toText(new Uint8Array(data))}`;
}

async function unlock(
  locked: string,
  theirKey: string,
  from: string,
  to: string,
): Promise<string> {
  const [iv, data] = locked.split(".");
  const text = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toBytes(iv!),
      additionalData: route(from, to),
    },
    await lockWith(theirKey),
    toBytes(data!),
  );
  return new TextDecoder().decode(text);
}

interface Own {
  at: number;
  /** not the sign-in itself, only enough to notice another one */
  mark: string;
}

const storageKey = (owner: string) => `feel_shared_youtube_${owner}`;

async function markOf(session: string | null): Promise<string> {
  if (!session) return "";
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(session),
  );
  return toText(new Uint8Array(hash).slice(0, 12));
}

function remember(owner: string, own: Own): Own {
  try {
    localStorage.setItem(storageKey(owner), JSON.stringify(own));
  } catch {
    // full: counts as unknown after the next start
  }
  return own;
}

let looked = "";

async function look(owner: string, stamp: () => number): Promise<Own> {
  let own: Own | null = null;
  try {
    own = JSON.parse(localStorage.getItem(storageKey(owner)) ?? "null");
  } catch {
    // counts as unknown
  }
  const first = looked !== owner;
  looked = owner;
  const mark = await markOf(getYoutubeSessionKey());
  if (own?.mark === mark) return own;
  // a sign-in that was there before, or got lost while Feel was closed: nobody
  // signed out, so it must not sign the other devices out
  if (!own || (first && !mark))
    return remember(owner, { at: mark ? 1 : 0, mark });
  return remember(owner, { at: stamp(), mark });
}

let others = new Map<string, YoutubeNote>();
const locked = new Map<string, { for: string; text: string }>();

export async function describeYoutube(
  owner: string,
  self: string,
  stamp: () => number,
): Promise<YoutubeNote | undefined> {
  if (!sharesYoutubeSignIn() || !globalThis.crypto?.subtle) return undefined;
  const own = await look(owner, stamp);
  const key = toText(
    new Uint8Array(
      await crypto.subtle.exportKey("raw", (await ownPair()).publicKey),
    ),
  );
  const note: YoutubeNote = { at: own.at, on: own.mark !== "", key };
  const tokens = getYoutubeAuthTokens();
  if (!note.on || !tokens) return note;
  const waiting = [...others]
    .filter(([, other]) => other.at < own.at)
    .slice(0, MOST_DEVICES);
  for (const [id, other] of waiting) {
    const wanted = `${other.key}|${own.at}|${tokens.expiresAt}`;
    let ready = locked.get(id);
    if (ready?.for !== wanted) {
      const session = { tokens, pageId: getYoutubePageId() };
      ready = {
        for: wanted,
        text: await lock(JSON.stringify(session), other.key, self, id),
      };
      locked.set(id, ready);
    }
    (note.locked ??= {})[id] = ready.text;
  }
  return note;
}

/** true when there is something to answer, so a waiting device gets it soon */
export async function receiveYoutube(
  owner: string,
  self: string,
  notes: Map<string, YoutubeNote>,
  stamp: () => number,
): Promise<boolean> {
  if (!sharesYoutubeSignIn() || !globalThis.crypto?.subtle) return false;
  const before = others;
  others = notes;
  const own = await look(owner, stamp);
  const [from, latest] =
    [...notes].sort(([, a], [, b]) => b.at - a.at)[0] ?? [];
  if (from && latest && latest.at > own.at) {
    if (!latest.on) {
      if (own.mark) dropYoutubeSession();
      remember(owner, { at: latest.at, mark: "" });
      return false;
    }
    const mine = latest.locked?.[self];
    // it answers as soon as it has seen this device's key
    if (!mine) return !before.has(from);
    try {
      const { tokens, pageId } = JSON.parse(
        await unlock(mine, latest.key, from, self),
      ) as { tokens: YoutubeAuthTokens; pageId: string | null };
      adoptYoutubeSession(tokens, pageId);
      remember(owner, {
        at: latest.at,
        mark: await markOf(getYoutubeSessionKey()),
      });
    } catch {
      // locked for this device before its last start, a new one is on its way
    }
    return false;
  }
  return [...notes].some(
    ([id, note]) =>
      own.mark !== "" && note.at < own.at && before.get(id)?.key !== note.key,
  );
}

export const onYoutubeChanged = onYoutubeAuthChanged;
