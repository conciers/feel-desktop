import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRoot, Root } from "react-dom/client";
import { act } from "react";

const session = vi.hoisted(() => ({ userId: "user-a" }));
const getHistory = vi.hoisted(() => vi.fn());

vi.mock("@/shared/api", () => ({
  api: {
    getHistory,
    getRadio: async (id: string) => ({
      items: [
        {
          id: id.replace("-seed", "-track"),
          title: "Related song",
          artists: [{ id: "other", name: "Other artist" }],
          durationMs: 180000,
        },
      ],
    }),
  },
  getAuthSession: () => ({ user: { id: session.userId } }),
  mediaUrl: (url: string) => url,
  toClientTrack: (track: any) => ({
    id: track.id,
    title: track.title,
    artists: track.artists.map((a: { name: string }) => a.name).join(", "),
    coverUrl: "",
    durationMs: 0,
    playCount: 0,
  }),
}));

import { useDailyMixes } from "./useDailyMixes";

vi.mock("@/features/settings/store/listeningStatsStore", () => ({
  useListeningStats: { getState: () => ({ accounts: {} }) },
}));

function mixesFor(owner: string) {
  return {
    items: [
      {
        playbackSessionId: `${owner}-session`,
        track: {
          id: `${owner}-seed`,
          title: "Favorite song",
          artists: [{ id: owner, name: `${owner} artist` }],
        },
        playedDurationMs: 180000,
        completed: true,
        loopCount: 0,
      },
    ],
    nextCursor: null,
  };
}

function Probe() {
  const { data } = useDailyMixes();
  return (
    <div data-testid="titles">
      {data.flatMap((mix) => mix.tracks.map((track) => track.id)).join("|")}
    </div>
  );
}

describe("useDailyMixes account switch", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    getHistory.mockImplementation(async () => mixesFor(session.userId));
  });

  afterEach(() => {
    act(() => root.unmount());
    document.body.removeChild(container);
  });

  it("never shows the previous account's cached mixes after signing in as someone else", async () => {
    session.userId = "user-a";
    await act(async () => {
      root.render(<Probe />);
    });
    expect(container.textContent).toBe("user-a-track");

    act(() => root.unmount());
    root = createRoot(container);
    session.userId = "user-b";

    let firstPaint = "";
    getHistory.mockImplementation(async () => {
      firstPaint = container.textContent ?? "";
      return mixesFor("user-b");
    });
    await act(async () => {
      root.render(<Probe />);
    });

    expect(firstPaint).not.toContain("user-a");
    expect(container.textContent).toBe("user-b-track");
    expect(getHistory).toHaveBeenCalledTimes(2);
  });

  it("refetches for the new account when the session changes while mounted", async () => {
    session.userId = "user-c";
    await act(async () => {
      root.render(<Probe />);
    });
    expect(container.textContent).toBe("user-c-track");

    session.userId = "user-d";
    await act(async () => {
      window.dispatchEvent(new Event("auth:changed"));
    });
    expect(container.textContent).toBe("user-d-track");
  });

  it("retries after a failed first load instead of staying empty", async () => {
    vi.useFakeTimers();
    try {
      session.userId = "user-e";
      getHistory
        .mockRejectedValueOnce(
          Object.assign(new Error("offline"), { status: 0 }),
        )
        .mockImplementationOnce(async () => mixesFor("user-e"));
      await act(async () => {
        root.render(<Probe />);
      });
      expect(container.textContent).toBe("");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_000);
      });
      expect(container.textContent).toBe("user-e-track");
    } finally {
      vi.useRealTimers();
    }
  });
});
