import { describe, it, expect, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({ windows: [] as any[] }));
vi.mock("node:fs", () => ({
  default: {
    readFileSync: () => {
      throw new Error("none");
    },
    writeFileSync: vi.fn(),
  },
}));
vi.mock("electron", () => ({
  app: { getPath: () => "/test" },
  screen: {
    getPrimaryDisplay: () => ({
      workArea: { x: 0, y: 0, width: 1920, height: 1080 },
    }),
    getDisplayMatching: () => ({
      workArea: { x: 0, y: 0, width: 1920, height: 1080 },
    }),
  },
  BrowserWindow: class {
    options: any;
    visible = false;
    webContents = {
      send: vi.fn(),
      on: vi.fn(),
      setWindowOpenHandler: vi.fn(),
      isLoading: () => false,
    };
    constructor(options: any) {
      this.options = options;
      mocks.windows.push(this);
    }
    on = vi.fn();
    setAlwaysOnTop = vi.fn();
    setBounds = vi.fn();
    isDestroyed = () => false;
    isVisible = () => this.visible;
    show = () => {
      this.visible = true;
    };
    showInactive = () => {
      this.visible = true;
    };
    hide = () => {
      this.visible = false;
    };
    focus = vi.fn();
    destroy = vi.fn();
    loadFile = vi.fn();
    loadURL = vi.fn();
    getBounds = () => this.options;
  },
}));
import { DetachedOverlays } from "./detached-overlays";
describe("independent overlay windows", () => {
  beforeEach(() => {
    mocks.windows.length = 0;
    delete process.env.VITE_DEV_SERVER_URL;
  });
  it("gives lyrics and search separate native windows and dimensions", () => {
    const parts = new DetachedOverlays("/preload", () => "/index");
    parts.setVisible(true);
    parts.toggleSearch();
    expect(mocks.windows).toHaveLength(2);
    expect(mocks.windows[0].options).toMatchObject({ width: 300, height: 280 });
    expect(mocks.windows[1].options).toMatchObject({ width: 760, height: 510 });
    expect(mocks.windows[0].options.resizable).toBe(false);
    expect(mocks.windows[1].options.resizable).toBe(false);
    expect(mocks.windows[0].loadFile).toHaveBeenCalledWith("/index", {
      hash: "/overlay?part=lyrics",
    });
    expect(mocks.windows[1].loadFile).toHaveBeenCalledWith("/index", {
      hash: "/overlay?part=search",
    });
  });
  it("hides search independently and forwards state only to visible parts", () => {
    const parts = new DetachedOverlays("/preload", () => "/index");
    parts.setVisible(true);
    parts.toggleSearch();
    parts.closeSearch();
    parts.update({ status: "playing" });
    expect(mocks.windows[0].visible).toBe(true);
    expect(mocks.windows[1].visible).toBe(false);
    expect(mocks.windows[1].webContents.send).not.toHaveBeenCalledWith(
      "overlay:state",
      { status: "playing" },
    );
    expect(parts.owns(mocks.windows[0].webContents)).toBe(true);
    expect(parts.owns({} as any)).toBe(false);
  });
  it("resizes only the requesting lyrics window and clamps the dimensions", () => {
    const parts = new DetachedOverlays("/preload", () => "/index");
    parts.setVisible(true);
    const win = mocks.windows[0];
    parts.resizeLyrics({} as any, 400, 400);
    expect(win.setBounds).not.toHaveBeenCalled();
    parts.resizeLyrics(win.webContents, 20, 9999);
    expect(win.setBounds).toHaveBeenCalledWith(expect.objectContaining({ width: 240, height: 1080 }));
  });
});
