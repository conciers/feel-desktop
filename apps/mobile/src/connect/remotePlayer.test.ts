import { beforeEach, describe, expect, it } from "vitest";
import { OptimisticRemote, parseRemoteState, positionAt } from "./remotePlayer";

const track = (id: string) => ({
  id,
  title: id,
  artists: "x",
  durationMs: 200_000,
});
const state = (over = {}) => ({
  status: "playing" as const,
  track: track("a"),
  queue: [track("a"), track("b")],
  positionMs: 10_000,
  durationMs: 200_000,
  volume: 0.5,
  ...over,
});

describe("remote player", () => {
  let remote: OptimisticRemote;
  beforeEach(() => {
    remote = new OptimisticRemote();
  });

  it("reads a computer that plays nothing", () => {
    const snapshot = parseRemoteState({}, 0);
    expect(snapshot).toMatchObject({
      status: "idle",
      track: null,
      queue: [],
      currentIndex: -1,
      volume: 1,
      repeat: "off",
    });
  });

  it("keeps the song moving between two answers and stops at its end", () => {
    const snapshot = parseRemoteState(state({ rate: 2 }), 1_000);
    expect(positionAt(snapshot, 3_000)).toBe(14_000);
    expect(positionAt(snapshot, 1_000_000)).toBe(200_000);
    expect(positionAt({ ...snapshot, status: "paused" }, 3_000)).toBe(10_000);
  });

  it("does not jump back when the server repeats an old position", () => {
    remote.receive(state(), 0);
    expect(remote.receive(state(), 1_500).positionMs).toBe(11_500);
  });

  it("counts from the moment the computer reported", () => {
    const remote = new OptimisticRemote();
    expect(remote.receive(state(), 20_000, 15_000).positionMs).toBe(15_000);
  });

  it("holds a tap until the computer confirms it", () => {
    remote.receive(state(), 0);
    expect(remote.apply({ status: "paused" }, 100)?.status).toBe("paused");
    expect(remote.receive(state(), 1_000).status).toBe("paused");
    expect(remote.receive(state({ status: "paused" }), 2_000).status).toBe(
      "paused",
    );
    // confirmed, so the next change made on the computer shows at once
    expect(remote.receive(state(), 3_000).status).toBe("playing");
  });

  it("gives up on a tap the computer never followed", () => {
    remote.receive(state(), 0);
    remote.apply({ volume: 0.9 }, 100);
    expect(remote.receive(state(), 5_000).volume).toBe(0.9);
    expect(remote.receive(state(), 11_000).volume).toBe(0.5);
  });

  it("takes everything back when a command fails", () => {
    remote.receive(state(), 0);
    remote.apply({ track: track("b") as never }, 100);
    expect(remote.view(100)?.currentIndex).toBe(1);
    remote.revert();
    expect(remote.view(100)?.currentIndex).toBe(0);
  });
});
