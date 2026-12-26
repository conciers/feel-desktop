import { describe, it, expect, beforeEach, vi } from "vitest";
import { useUpdaterStore } from "./updaterStore";

describe("updaterStore", () => {
  beforeEach(() => {
    useUpdaterStore.getState().reset();
    vi.restoreAllMocks();
  });

  it("handles check for updates when update is available", async () => {
    window.feelElectron = {
      checkForUpdates: vi.fn().mockResolvedValue({
        available: true,
        version: "0.1.28",
        releaseNotes: "New features and bug fixes",
      }),
    } as any;

    await useUpdaterStore.getState().checkForUpdates();

    const state = useUpdaterStore.getState();
    expect(state.status).toBe("available");
    expect(state.isDialogOpen).toBe(true);
    expect(state.updateInfo?.version).toBe("0.1.28");
    expect(state.updateInfo?.releaseNotes).toBe("New features and bug fixes");
  });

  it("handles skipping an update", async () => {
    window.feelElectron = {
      checkForUpdates: vi.fn().mockResolvedValue({
        available: true,
        version: "0.1.28",
      }),
    } as any;

    await useUpdaterStore.getState().checkForUpdates();
    expect(useUpdaterStore.getState().isDialogOpen).toBe(true);

    useUpdaterStore.getState().skipUpdate();
    expect(useUpdaterStore.getState().isDialogOpen).toBe(false);
    expect(useUpdaterStore.getState().dismissedVersion).toBe("0.1.28");

    // checking again shouldn't pop open the dialog if already dismissed
    await useUpdaterStore.getState().checkForUpdates();
    expect(useUpdaterStore.getState().isDialogOpen).toBe(false);
  });

  it("initiates download and tracks status transitions", async () => {
    const downloadMock = vi.fn().mockResolvedValue({ success: true });
    window.feelElectron = {
      downloadUpdate: downloadMock,
    } as any;

    useUpdaterStore.setState({
      status: "available",
      isDialogOpen: true,
      updateInfo: { version: "0.1.28" },
    });

    await useUpdaterStore.getState().startDownload();

    expect(downloadMock).toHaveBeenCalledTimes(1);
    const state = useUpdaterStore.getState();
    expect(state.status).toBe("downloading");
    expect(state.isDialogOpen).toBe(false);
  });

  it("triggers quit and install action", async () => {
    const installMock = vi.fn().mockResolvedValue(true);
    window.feelElectron = {
      quitAndInstall: installMock,
    } as any;

    useUpdaterStore.setState({
      status: "downloaded",
      updateInfo: { version: "0.1.28" },
    });

    await useUpdaterStore.getState().installUpdate();
    expect(installMock).toHaveBeenCalledTimes(1);
  });

  it("keeps an update that waits for a restart", async () => {
    // the app calls an update up to date once it is on the disk
    const check = vi.fn().mockResolvedValue({ available: false });
    window.feelElectron = { checkForUpdates: check } as any;
    useUpdaterStore.setState({
      status: "downloaded",
      updateInfo: { version: "0.1.28" },
    });

    await useUpdaterStore.getState().checkForUpdates();
    expect(useUpdaterStore.getState().status).toBe("downloaded");
  });

  it("keeps an update that arrives while a check runs", async () => {
    let answer = (_: unknown) => {};
    window.feelElectron = {
      checkForUpdates: () => new Promise((done) => (answer = done)),
    } as any;

    const checking = useUpdaterStore.getState().checkForUpdates();
    useUpdaterStore.setState({ status: "downloaded" });
    answer({ available: false });
    await checking;
    expect(useUpdaterStore.getState().status).toBe("downloaded");
  });

  it("shows a known update while it checks again", async () => {
    let answer = (_: unknown) => {};
    window.feelElectron = {
      checkForUpdates: () => new Promise((done) => (answer = done)),
    } as any;
    useUpdaterStore.setState({
      status: "available",
      updateInfo: { version: "0.1.28" },
    });

    const checking = useUpdaterStore.getState().checkForUpdates();
    expect(useUpdaterStore.getState().status).toBe("available");
    answer({ available: true, version: "0.1.29" });
    await checking;
    expect(useUpdaterStore.getState().updateInfo?.version).toBe("0.1.29");
  });

  it("names the version that was downloaded last", () => {
    let arrive = (_: { version: string }) => {};
    window.feelElectron = {
      onUpdateDownloaded: (call: typeof arrive) => {
        arrive = call;
        return () => {};
      },
    } as any;
    useUpdaterStore.setState({ updateInfo: { version: "0.1.28" } });

    const stop = useUpdaterStore.getState().initUpdaterListeners();
    arrive({ version: "0.1.29" });
    stop();
    expect(useUpdaterStore.getState().updateInfo?.version).toBe("0.1.29");
  });

  it("triggers simulated test update", () => {
    useUpdaterStore.getState().triggerTestUpdate();

    const state = useUpdaterStore.getState();
    expect(state.isTestMode).toBe(true);
    expect(state.status).toBe("available");
    expect(state.isDialogOpen).toBe(true);
    expect(state.updateInfo?.version).toBe("9.9.9-test");
  });
});
