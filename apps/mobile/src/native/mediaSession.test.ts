import { describe, expect, it, vi } from "vitest";
import { PhoneMediaSession } from "./mediaSession";

describe("PhoneMediaSession", () => {
  it("hands the song, state and position to the phone", () => {
    const send = vi.fn();
    const session = new PhoneMediaSession(send);
    session.metadata = {
      title: "Tidal",
      artist: "Maren Voss",
      album: "Feel",
      artwork: [{ src: "small" }, { src: "large" }],
    };
    session.playbackState = "playing";
    session.playbackState = "playing";
    session.setPositionState({
      duration: 186.4,
      position: 12,
      playbackRate: 1.25,
    });
    expect(send.mock.calls).toEqual([
      [
        "media.metadata",
        {
          title: "Tidal",
          artist: "Maren Voss",
          album: "Feel",
          artwork: "large",
        },
      ],
      ["media.state", { state: "playing" }],
      ["media.position", { durationMs: 186400, positionMs: 12000, rate: 1.25 }],
    ]);
  });

  it("runs the handler of a pressed button", () => {
    const session = new PhoneMediaSession(vi.fn());
    const seek = vi.fn();
    session.setActionHandler("seekto", seek);
    session.dispatch({ action: "seekto", seekTime: 30 });
    session.dispatch({ action: "nexttrack" });
    expect(seek).toHaveBeenCalledExactlyOnceWith({
      action: "seekto",
      seekTime: 30,
    });
  });
});
