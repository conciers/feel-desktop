vi.mock("@/features/player/ui/SongCardWithMenu", () => ({
  default: () => <span>Pinned song</span>,
}));
vi.mock("@/features/player/engine/playerEngine", () => ({
  playerEngine: { playTrack: vi.fn() },
}));
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const profile = vi.hoisted(() => ({
  user: {
    id: "u",
    username: "listener",
    displayName: "Listener",
    bio: "A real profile bio",
    profileStyle: { discordUsername: "listener.discord" },
  },
  logout: vi.fn().mockResolvedValue(undefined),
  closeSearch: vi.fn(),
}));
vi.mock("@/features/auth/store/authStore", () => ({
  useAuthStore: (selector: any) =>
    selector({ user: profile.user, logout: profile.logout }),
}));
vi.mock("@/shared/api", () => ({
  api: {
    getUserProfile: async () => ({ followersCount: 3, followingCount: 2 }),
  },
}));
vi.mock("@/shared/lib", () => ({
  usePageBackdrop: () => {},
  cn: (...values: any[]) => values.filter(Boolean).join(" "),
}));
vi.mock("@/shared/ui/ProfileName", () => ({
  ProfileName: ({ user }: any) => <span>{user.displayName}</span>,
}));
vi.mock("@/shared/ui/UserAvatar", () => ({
  UserAvatar: () => <span>Avatar</span>,
}));
vi.mock("@/features/settings/ui/tabs/ListeningStatistics", () => ({
  ListeningStatistics: () => <div>Listening statistics content</div>,
}));
vi.mock("@/features/library/store/modalStore", () => ({
  useModalStore: { getState: () => ({ closeSearch: profile.closeSearch }) },
}));
vi.mock("@/widgets/sidebar/ui/SidebarNavItems", () => ({
  SidebarNavItems: () => <span>Navigation</span>,
}));
vi.mock("@/widgets/sidebar/ui/SidebarSettingsButton", () => ({
  SidebarSettingsButton: () => <button>Settings</button>,
}));
import ProfilePage from "./ProfilePage";
import Sidebar from "@/widgets/sidebar/ui/Sidebar";
function Location() {
  return <output>{useLocation().pathname}</output>;
}
describe("profile destination", () => {
  let container: HTMLDivElement, root: Root;
  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });
  it("opens the actual profile route from the sidebar avatar", async () => {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <Sidebar searchOpen={false} onSearchToggle={() => {}} />
          <Location />
        </MemoryRouter>,
      ),
    );
    act(() =>
      (
        container.querySelector(
          '[aria-label="Open profile menu"]',
        ) as HTMLButtonElement
      ).click(),
    );
    act(() =>
      Array.from(document.querySelectorAll('[role="menuitem"]'))
        .find((x) => x.textContent?.includes("Your profile"))!
        .dispatchEvent(new MouseEvent("click", { bubbles: true })),
    );
    expect(container.querySelector("output")?.textContent).toBe("/profile");
    expect(profile.closeSearch).toHaveBeenCalled();
  });
  it("only logs out when Log Out is selected from the avatar context menu", async () => {
    profile.logout.mockClear();
    await act(async () =>
      root.render(
        <MemoryRouter>
          <Sidebar searchOpen={false} onSearchToggle={() => {}} />
          <Location />
        </MemoryRouter>,
      ),
    );
    act(() =>
      container
        .querySelector('[aria-label="Open profile menu"]')!
        .dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: 30,
            clientY: 500,
          }),
        ),
    );
    expect(profile.logout).not.toHaveBeenCalled();
    const button = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    ).find((x) => x.textContent?.includes("Log Out"));
    expect(button).toBeDefined();
    await act(async () => button!.click());
    expect(profile.logout).toHaveBeenCalledOnce();
    expect(container.querySelector("output")?.textContent).toBe("/login");
  });
  it("shows identity, bio and statistics with an explicit edit action", async () => {
    const edit = vi.fn();
    window.addEventListener("feel:edit-profile", edit);
    await act(async () => root.render(<ProfilePage />));
    expect(container.textContent).toContain("A real profile bio");
    expect(container.textContent).toContain("@listener");
    expect(container.textContent).toContain("listener.discord");
    expect(container.textContent).toContain("Listening statistics content");
    expect(edit).not.toHaveBeenCalled();
    act(() =>
      Array.from(container.querySelectorAll("button"))
        .find((x) => x.textContent?.includes("Edit profile"))!
        .click(),
    );
    expect(edit).toHaveBeenCalledOnce();
    window.removeEventListener("feel:edit-profile", edit);
  });
});
