import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { LeftLine } from "@mingcute/react";
import { useTheme } from "next-themes";
import AmbientTopGlow from "@/features/navigation/ui/AmbientTopGlow";
import DynamicBlurBackground from "@/features/navigation/ui/DynamicBlurBackground";
import { FullscreenRouteContext } from "@/features/navigation/fullscreenRouteContext";
import { useDisableButtonFocus } from "@/features/navigation/hooks/useDisableButtonFocus";
import {
  AddToLibraryModal,
  AddToPlaylistModal,
  CreatePlaylistModal,
  ImportLikesModal,
  ImportReviewModal,
  LocalDropZone,
  RemoveFromLibraryModal,
  RemoveFromPlaylistModal,
  useModalStore,
} from "@/features/library";
import {
  FullscreenPlayer,
  MiniPlayer,
  playerEngine,
  usePlayerStore,
} from "@/features/player";
import { useFocusedPlayback } from "@/features/player/hooks/useFocusedPlayback";
import { SettingsModal, useClassicSurfaces } from "@/features/settings";
import { DirectMessages } from "@/features/social/DirectMessages";
import { useSocial } from "@/features/social/social";
import { RoomBar, RoomChat } from "@/features/social/SocialPage";
import { UpdateModal, UpdateToastBridge } from "@/features/updater";
import { YoutubeSignInNotice } from "@/features/youtube-auth";
import { useTranslation } from "@/languages";
import { setBackFallback, useBack } from "~/app/backStack";
import { revealApp } from "~/app/boot";
import { startConnect } from "~/connect/connectStore";
import { DevicePicker } from "~/connect/DevicePicker";
import { useRemoteLyrics } from "~/connect/usePlayer";
import { tapFeedback } from "~/native/haptics";
import { CutPlayback } from "@/features/cuts/CutPlayback";
import { FloatingPlayer } from "~/player/FloatingPlayer";
import { SearchScreen } from "~/search/SearchScreen";
import { TabBar } from "~/shell/TabBar";
import { useScrollCompact } from "~/shell/useScrollCompact";
import { EASE } from "~/ui/Sheet";

const AppOverlays = memo(function AppOverlays() {
  return (
    <>
      <AddToPlaylistModal />
      <AddToLibraryModal />
      <RemoveFromPlaylistModal />
      <RemoveFromLibraryModal />
      <ImportLikesModal />
      <CreatePlaylistModal />
      <ImportReviewModal />
      <LocalDropZone />
      <SettingsModal />
      <UpdateModal />
      <YoutubeSignInNotice />
      <UpdateToastBridge />
      <RoomChat />
      <DirectMessages />
      <DevicePicker />
      <CutPlayback />
    </>
  );
});

/** pages that are opened from somewhere, and so need a way back */
const isDeepPage = (pathname: string) =>
  pathname === "/artist" ||
  pathname === "/collection" ||
  pathname === "/library/playlist" ||
  pathname === "/library/local";

const DOCK_LAYOUT = { type: "spring", stiffness: 360, damping: 34 } as const;

export default function AppFrame({ children }: { children: ReactNode }) {
  useFocusedPlayback();
  useDisableButtonFocus();
  useRemoteLyrics();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { t, locale } = useTranslation();
  const searchOpen = useModalStore((state) => state.searchOpen);
  const closeSearch = useModalStore((state) => state.closeSearch);
  const openSettings = useModalStore((state) => state.openSettings);
  const playerOpen = usePlayerStore((state) => state.fullscreen);
  const setPlayerOpen = usePlayerStore((state) => state.setFullscreen);
  const classicSurfaces = useClassicSurfaces();
  const isDark = useTheme().resolvedTheme !== "light";
  const compact = useScrollCompact(pathname + search);
  const [playerSettled, setPlayerSettled] = useState(false);

  const hasTrack = useSyncExternalStore(
    playerEngine.subscribe,
    () => playerEngine.getSnapshot().currentTrack !== null,
  );
  const showMiniPlayer = useSyncExternalStore(playerEngine.subscribe, () => {
    const { currentTrack, status } = playerEngine.getSnapshot();
    return currentTrack !== null && status !== "idle";
  });

  const inRoom = useSocial((state) => state.room !== null);

  const isPlayerRoute = pathname === "/player";
  const isPlayerVisible = isPlayerRoute || playerOpen;
  const pageRef = useRef<ReactNode>(null);
  if (!isPlayerRoute) pageRef.current = children;

  useEffect(() => {
    revealApp();
    startConnect();
  }, []);

  useEffect(() => {
    if (pathname !== "/settings") return;
    openSettings();
    navigate("/", { replace: true });
  }, [pathname, openSettings, navigate]);

  const closePlayer = useCallback(() => {
    if (playerOpen) setPlayerOpen(false);
    else if (isPlayerRoute) navigate("/", { replace: true });
  }, [playerOpen, isPlayerRoute, navigate, setPlayerOpen]);
  useBack(isPlayerVisible, closePlayer);

  useEffect(() => {
    if (isPlayerVisible && !hasTrack) closePlayer();
  }, [isPlayerVisible, hasTrack, closePlayer]);

  useEffect(() => {
    if (isPlayerVisible) closeSearch();
    else setPlayerSettled(false);
  }, [isPlayerVisible, closeSearch]);

  // like a native app: deep pages go back, tabs return home, home leaves
  useEffect(
    () =>
      setBackFallback(() => {
        if (pathname === "/") return false;
        if (isDeepPage(pathname) && window.history.length > 1) navigate(-1);
        else navigate("/", { replace: true });
        return true;
      }),
    [pathname, navigate],
  );

  const insets = {
    "--mini-height": showMiniPlayer ? "62px" : "0px",
    "--room-height": inRoom ? "38px" : "0px",
    "--dock-height":
      "calc(var(--tabs-height) + var(--mini-height) + var(--room-height) + var(--dock-bottom))",
    "--page-inset-top": isDeepPage(pathname)
      ? "calc(var(--safe-top) + 54px)"
      : "calc(var(--safe-top) + 10px)",
    "--page-inset-bottom": "calc(var(--dock-height) + 14px)",
    "--floating-inset-bottom": "var(--dock-height)",
    "--fan-lift": `calc(${showMiniPlayer ? 80 : 18}px + var(--room-height))`,
  } as CSSProperties;

  return (
    <div
      className="feel-shell relative h-full w-full overflow-hidden bg-bg-canvas"
      style={insets}
    >
      {classicSurfaces ? (
        isDark && <AmbientTopGlow />
      ) : (
        <DynamicBlurBackground isDark={isDark} />
      )}

      <motion.main
        data-page
        dir={locale === "ar" || locale === "fa" ? "rtl" : "ltr"}
        aria-hidden={searchOpen || isPlayerVisible || undefined}
        className="absolute inset-0 z-10"
        initial={false}
        animate={{ scale: searchOpen ? 0.96 : 1, opacity: searchOpen ? 0 : 1 }}
        transition={{ duration: 0.26, ease: EASE }}
      >
        <motion.div
          key={pathname + search}
          initial={{
            opacity: 0,
            x: isDeepPage(pathname) ? 28 : 0,
            y: isDeepPage(pathname) ? 0 : 10,
          }}
          animate={{
            opacity: 1,
            x: 0,
            y: 0,
            transitionEnd: { transform: "none" },
          }}
          transition={{ duration: 0.3, ease: EASE }}
          className="h-full w-full"
        >
          {isPlayerRoute ? pageRef.current : children}
        </motion.div>
      </motion.main>

      <span aria-hidden="true" className="feel-status-scrim" />

      <AnimatePresence>
        {isDeepPage(pathname) && !searchOpen && (
          <motion.button
            key="back"
            type="button"
            aria-label={t("common.back")}
            initial={{ opacity: 0, x: -14, scale: 0.8 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -14, scale: 0.8 }}
            transition={{ type: "spring", stiffness: 400, damping: 28 }}
            whileTap={{ scale: 0.88 }}
            onClick={() => {
              tapFeedback();
              if (window.history.length > 1) navigate(-1);
              else navigate("/library");
            }}
            className="feel-dock absolute left-[14px] top-[calc(var(--safe-top)+6px)] z-[35] grid h-[42px] w-[42px] place-items-center rounded-full border-0 p-0 text-text-primary"
          >
            <LeftLine size={21} />
          </motion.button>
        )}
      </AnimatePresence>

      <SearchScreen open={searchOpen} onClose={closeSearch} />

      <div className="feel-dock-slot absolute inset-x-[10px] bottom-(--dock-bottom) z-[50]">
        <RoomBar />
        <motion.div
          layout
          transition={DOCK_LAYOUT}
          className="feel-dock relative mx-auto max-w-[560px] p-0"
          style={{ borderRadius: 26 }}
        >
          <AnimatePresence initial={false}>
            {showMiniPlayer && (
              <motion.div
                key="mini-player"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 62, opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.32, ease: EASE }}
                className="overflow-hidden"
              >
                <MiniPlayer
                  embedded
                  onFullscreenOpen={() => setPlayerOpen(true)}
                />
              </motion.div>
            )}
          </AnimatePresence>
          <TabBar compact={compact && !searchOpen} />
        </motion.div>
      </div>

      <AnimatePresence>
        {isPlayerRoute ? (
          <FullscreenRouteContext.Provider value key="route">
            {children}
          </FullscreenRouteContext.Provider>
        ) : (
          playerOpen && (
            <motion.div
              key="player"
              className="absolute inset-0 z-[70]"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.36, ease: EASE }}
              onAnimationComplete={() => setPlayerSettled(playerOpen)}
            >
              <FullscreenPlayer
                onClose={closePlayer}
                effectsReady={playerSettled}
              />
            </motion.div>
          )
        )}
      </AnimatePresence>

      <AppOverlays />
      <FloatingPlayer />
    </div>
  );
}
