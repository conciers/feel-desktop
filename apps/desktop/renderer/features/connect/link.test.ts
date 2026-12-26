import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Link = typeof import("./link");

/** two ends that find each other by the text of their descriptions */
const peers = new Map<string, FakePeer>();
let made = 0;

class FakeChannel {
  readyState = "connecting";
  other?: FakeChannel;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  muted = false;
  send(data: string) {
    if (!this.muted) setTimeout(() => this.other?.onmessage?.({ data }), 1);
  }
  close() {
    if (this.readyState === "closed") return;
    this.readyState = "closed";
    setTimeout(() => {
      if (!this.other) return;
      this.other.readyState = "closed";
      this.other.onclose?.();
    }, 1);
  }
}

class FakePeer {
  iceGatheringState = "complete";
  connectionState = "new";
  onconnectionstatechange: (() => void) | null = null;
  ondatachannel: ((event: { channel: FakeChannel }) => void) | null = null;
  localDescription: { sdp: string } | null = null;
  remote = "";
  channel: FakeChannel | null = null;
  sdp = `peer-${++made}`;
  addEventListener() {}
  close() {}
  createDataChannel() {
    return (this.channel = new FakeChannel());
  }
  async setLocalDescription() {
    this.localDescription = { sdp: this.sdp };
    peers.set(this.sdp, this);
  }
  async setRemoteDescription({ type, sdp }: { type: string; sdp: string }) {
    this.remote = sdp;
    if (type !== "answer") return;
    const mine = this.channel!;
    const theirs = new FakeChannel();
    mine.other = theirs;
    theirs.other = mine;
    peers.get(sdp)!.ondatachannel!({ channel: theirs });
    for (const end of [theirs, mine]) {
      end.readyState = "open";
      end.onopen?.();
    }
  }
}

async function device(id: string) {
  vi.resetModules();
  const link: Link = await import("./link");
  let listener = () => {};
  const at = {
    id,
    link,
    state: { status: "paused", queue: [{ id: "one" }] } as any,
    changed: () => listener(),
    execute: vi.fn(async (_command: any) => {}),
    prepare: vi.fn(),
    tell: vi.fn(),
    heard: vi.fn(),
  };
  link.linkHooks.onState = at.heard;
  link.startLink({
    id: () => id,
    state: () => at.state,
    watch: (next) => {
      listener = next;
      return () => {};
    },
    execute: at.execute,
    prepare: at.prepare,
    tell: at.tell,
  });
  return at;
}
type Device = Awaited<ReturnType<typeof device>>;

/** what the server does: everybody reads the notes of the other */
const report = (from: Device, to: Device, ageMs = 0) =>
  to.link.receiveLink(
    from.id,
    JSON.parse(JSON.stringify(from.link.describeLink())),
    ageMs,
  );

async function meet(a: Device, b: Device) {
  for (let round = 0; round < 3; round++) {
    report(a, b);
    report(b, a);
    await vi.advanceTimersByTimeAsync(10);
  }
}

describe("link", () => {
  let a: Device;
  let b: Device;
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal("RTCPeerConnection", FakePeer);
    a = await device("a");
    b = await device("b");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("finds the other device through the notes", async () => {
    await meet(a, b);
    expect(a.link.isLinked("b")).toBe(true);
    expect(b.link.isLinked("a")).toBe(true);
    expect(a.link.isLinking()).toBe(false);
    // the descriptions have done their work
    expect(a.link.describeLink()!.to).toBeUndefined();
  });

  it("leaves devices alone that have not reported lately", async () => {
    report(b, a, 60_000);
    await vi.advanceTimersByTimeAsync(10);
    expect(a.link.isLinking()).toBe(false);
  });

  it("carries commands and their errors", async () => {
    await meet(a, b);
    const sent = a.link.commandOverLink("b", { type: "pause" });
    await vi.advanceTimersByTimeAsync(10);
    await sent;
    expect(b.execute).toHaveBeenCalledWith({ type: "pause" });
    b.execute.mockRejectedValueOnce(new Error("No such song"));
    const failed = expect(
      a.link.commandOverLink("b", { type: "playTrack" }),
    ).rejects.toThrow("No such song");
    await vi.advanceTimersByTimeAsync(10);
    await failed;
  });

  it("says when there is no direct way", () => {
    expect(a.link.commandOverLink("b", { type: "pause" })).toBeNull();
  });

  it("pushes the state, the queue only when it changed", async () => {
    await meet(a, b);
    b.heard.mockClear();
    a.state = { ...a.state, status: "playing" };
    a.changed();
    a.changed();
    await vi.advanceTimersByTimeAsync(100);
    expect(b.heard).toHaveBeenCalledTimes(1);
    expect(b.heard).toHaveBeenCalledWith("a", {
      status: "playing",
      queue: [{ id: "one" }],
    });
  });

  it("shows a linked device as its line describes it", async () => {
    await meet(a, b);
    const old = { id: "b", ageMs: 9_000, state: { status: "playing" } };
    const now = a.link.freshen(old);
    expect(now.state.status).toBe("paused");
    expect(now.ageMs).toBeLessThan(2_500);
  });

  it("knows at once when the other app is closed", async () => {
    await meet(a, b);
    b.link.closeLinks();
    await vi.advanceTimersByTimeAsync(10);
    expect(a.link.isLinked("b")).toBe(false);
    expect(a.link.freshen({ id: "b", ageMs: 500 }).ageMs).toBeGreaterThan(
      60_000,
    );
  });

  it("gives up a line that went quiet and finds a new one", async () => {
    await meet(a, b);
    for (const peer of peers.values())
      if (peer.channel) peer.channel.muted = peer.channel.other!.muted = true;
    const lost = expect(
      a.link.commandOverLink("b", { type: "pause" }),
    ).rejects.toThrow("The connection was lost.");
    await vi.advanceTimersByTimeAsync(10_000);
    await lost;
    expect(a.link.isLinked("b")).toBe(false);
    expect(b.link.isLinked("a")).toBe(false);
    await meet(a, b);
    expect(a.link.isLinked("b")).toBe(true);
  });

  it("does not wait forever for an answer", async () => {
    report(b, a);
    await vi.advanceTimersByTimeAsync(10);
    expect(a.link.isLinking()).toBe(true);
    await vi.advanceTimersByTimeAsync(26_000);
    expect(a.link.isLinking()).toBe(false);
    // not again with every report
    report(b, a);
    expect(a.link.isLinking()).toBe(false);
    a.link.wakeLinks();
    report(b, a);
    expect(a.link.isLinking()).toBe(true);
  });
});
