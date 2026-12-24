// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import type { YoutubeNote } from "./youtubeHandover";

interface Session {
  refreshToken: string;
}

let clock = 1_000;
const stamp = () => ++clock;

/** a device of its own: own memory, own storage, own YouTube session */
async function device(id: string, start: string | null) {
  let session: Session | null = start ? { refreshToken: start } : null;
  const storage = new Map<string, string>();
  const use = () =>
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
    });
  const load = async () => {
    vi.resetModules();
    vi.doMock("@/shared/youtube", () => ({
      adoptYoutubeSession: (next: Session) => (session = next),
      dropYoutubeSession: () => (session = null),
      getYoutubeAuthTokens: () => session,
      getYoutubePageId: () => null,
      getYoutubeSessionKey: () => session && `${session.refreshToken}:`,
      onYoutubeAuthChanged: () => {},
      sharesYoutubeSignIn: () => true,
    }));
    return import("./youtubeHandover");
  };
  let feel = await load();
  return {
    id,
    signIn: (token: string | null) =>
      (session = token ? { refreshToken: token } : null),
    account: () => session?.refreshToken ?? null,
    restart: async () => void (feel = await load()),
    describe: () => (use(), feel.describeYoutube("me", id, stamp)),
    receive: (notes: Map<string, YoutubeNote>) => (
      use(),
      feel.receiveYoutube("me", id, notes, stamp)
    ),
  };
}

type Device = Awaited<ReturnType<typeof device>>;

/** both report and read a few times, as they do every few seconds */
async function talk(...devices: Device[]) {
  const sent: string[] = [];
  for (let round = 0; round < 4; round++) {
    const notes = new Map<string, YoutubeNote>();
    for (const one of devices) notes.set(one.id, (await one.describe())!);
    sent.push(JSON.stringify([...notes]));
    for (const one of devices) {
      const others = new Map(notes);
      others.delete(one.id);
      await one.receive(others);
    }
  }
  return sent.join();
}

beforeEach(() => vi.unstubAllGlobals());

it("passes a sign-in on without anyone in between reading it", async () => {
  const phone = await device("phone", null);
  const computer = await device("computer", "secret-token");
  const sent = await talk(phone, computer);
  expect(phone.account()).toBe("secret-token");
  expect(sent).not.toContain("secret-token");
  // and stops sending it once everybody has it
  expect((await computer.describe())!.locked).toBeUndefined();
});

it("signs out everywhere, and the newest account wins", async () => {
  const phone = await device("phone", null);
  const computer = await device("computer", "one");
  await talk(phone, computer);
  phone.signIn(null);
  await talk(phone, computer);
  expect(computer.account()).toBe(null);
  computer.signIn("two");
  await talk(phone, computer);
  expect(phone.account()).toBe("two");
});

it("leaves two accounts alone that were there before", async () => {
  const phone = await device("phone", "mine");
  const computer = await device("computer", "yours");
  await talk(phone, computer);
  expect([phone.account(), computer.account()]).toEqual(["mine", "yours"]);
});

it("does not sign others out when a device lost its sign-in", async () => {
  const phone = await device("phone", null);
  const computer = await device("computer", "one");
  await talk(phone, computer);
  phone.signIn(null);
  await phone.restart();
  await talk(phone, computer);
  expect([phone.account(), computer.account()]).toEqual(["one", "one"]);
});

it("ignores a sign-in that was locked for another device", async () => {
  const phone = await device("phone", null);
  const tablet = await device("tablet", null);
  const computer = await device("computer", "one");
  const first = new Map([["phone", (await phone.describe())!]]);
  await computer.receive(first);
  const note = (await computer.describe())!;
  note.locked = { tablet: note.locked!.phone! };
  await tablet.describe();
  await tablet.receive(new Map([["computer", note]]));
  expect(tablet.account()).toBe(null);
});
