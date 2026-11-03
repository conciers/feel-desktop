import { UiText } from "@/languages/UiText";
import { usePlayerStore } from "@/features/player/store/playerStore";
import { playerEngine } from "@/features/player/engine/playerEngine";
import { api, toClientTrack } from "@/shared/api";
import { showToast } from "@/shared/ui/Toast";
import {
  LuPlay,
  LuPause,
  LuShuffle,
  LuListPlus,
  LuEllipsisVertical,
} from "react-icons/lu";
import { motion } from "framer-motion";
import { PlaylistArtwork } from "./PlaylistArtwork";
import { Link } from "react-router-dom";
import { memo, useCallback, useState, type ReactNode } from "react";
import { PlaylistFill } from "@mingcute/react";
import DropdownMenu from "@/shared/ui/DropdownMenu";
import type { DropdownMenuItem } from "@/shared/ui/DropdownMenu";
import type { PlaylistVariant } from "../types";
import CoverImage from "@/features/covers/ui/CoverImage";

export interface PlaylistCardProps {
  title: string;
  trackCount?: number;
  author: string;
  imageUrl: string;
  coverUrls?: string[];
  variant?: PlaylistVariant;
  href?: string;
  linkState?: unknown;
  onPointerDown?: () => void;
  onClick?: () => void;
  badge?: ReactNode;
  className?: string;
  menuItems?: DropdownMenuItem[];
}

function CoverCollage({ urls, title }: { urls: string[]; title: string }) {
  const count = Math.min(urls.length, 4);

  if (count === 1) {
    return (
      <CoverImage
        src={urls[0]}
        alt={title}
        fill
        sizes="(max-width: 768px) 50vw, (max-width: 1200px) 25vw, 16vw"
        className="object-cover transition-all duration-300 group-hover:brightness-[1.15]"
        draggable={false}
        unoptimized
      />
    );
  }

  const cells = urls.slice(0, count);

  return (
    <div className="absolute inset-0 grid grid-cols-2 gap-[1.5px] bg-border-alpha-8">
      {cells.map((url, i) => {
        const spanFull = count === 3 && i === 0;
        return (
          <div
            key={i}
            className={`relative overflow-hidden${spanFull ? " row-span-2" : ""}`}
          >
            <CoverImage
              src={url}
              alt={`${title} cover ${i + 1}`}
              fill
              sizes="(max-width: 768px) 25vw, 12vw"
              className="object-cover transition-all duration-300 group-hover:brightness-[1.15]"
              draggable={false}
              unoptimized
            />
          </div>
        );
      })}
    </div>
  );
}

function PlaylistCard({
  title,
  author,
  trackCount,
  imageUrl,
  coverUrls,
  variant = "playlist",
  href,
  linkState,
  onPointerDown,
  onClick,
  badge,
  className = "",
  menuItems,
}: PlaylistCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{
    x: number;
    y: number;
  } | null>(null);

  const [actionBusy, setActionBusy] = useState(false);
  const playlistId = href
    ? new URLSearchParams(href.split("?")[1] || "").get("id")
    : null;
  const playing = usePlayerStore(
    (s) =>
      s.playbackContext === `playlist:${playlistId}` &&
      (s.status === "playing" || s.status === "loading"),
  );
  const runAction = async (action: "play" | "shuffle" | "queue") => {
    if (actionBusy || !playlistId) return;
    if (action === "play" && playing) {
      playerEngine.pause();
      return;
    }
    setActionBusy(true);
    try {
      const result = href?.startsWith("/library/playlist")
        ? (await api.getUserPlaylist(playlistId)).items.map((item) =>
            toClientTrack(item.track),
          )
        : (await api.getPlaylist(playlistId)).tracks.map(toClientTrack);
      if (!result.length) {
        showToast("This playlist is empty.", "info");
        return;
      }
      if (action === "queue") {
        for (const track of result) playerEngine.addToQueue(track);
        showToast("Added playlist to queue", "checkmark");
      } else if (action === "shuffle") {
        playerEngine.clearQueue();
        await playerEngine.playShuffled(
          result,
          `playlist:${playlistId}`,
          imageUrl,
        );
      } else {
        playerEngine.clearQueue();
        playerEngine.playTrack(
          result[0],
          result,
          `playlist:${playlistId}`,
          imageUrl,
        );
      }
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : "Could not load playlist.",
        "info",
      );
    } finally {
      setActionBusy(false);
    }
  };
  const hoverActions =
    variant === "playlist" && playlistId ? (
      <div className="absolute top-0 inset-x-0 aspect-square rounded-md overflow-hidden pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200">
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
        <div className="absolute bottom-3 inset-x-3 flex items-center justify-between text-white pointer-events-auto">
          {(
            [
              {
                label: playing ? "Pause" : "Play",
                icon: playing ? LuPause : LuPlay,
                action: "play",
              },
              { label: "Shuffle", icon: LuShuffle, action: "shuffle" },
              { label: "Add to queue", icon: LuListPlus, action: "queue" },
            ] as const
          ).map(({ label, icon: Icon, action }) => (
            <motion.button
              key={action}
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.85 }}
              type="button"
              aria-label={`${label} ${title}`}
              title={label}
              disabled={actionBusy}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void runAction(action);
              }}
              className="grid place-items-center w-7 h-7 p-0 border-0 rounded-full bg-transparent text-white cursor-pointer disabled:opacity-40"
            >
              <Icon size={19} />
            </motion.button>
          ))}
          {menuItems?.length ? (
            <button
              type="button"
              aria-label={`More options for ${title}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const rect = e.currentTarget.getBoundingClientRect();
                setMenuPosition({ x: rect.left, y: rect.bottom });
                setMenuOpen(true);
              }}
              className="grid place-items-center w-7 h-7 p-0 border-0 bg-transparent text-white cursor-pointer"
            >
              <LuEllipsisVertical size={19} />
            </button>
          ) : null}
        </div>
      </div>
    ) : null;

  const effectiveUrls =
    coverUrls && coverUrls.length > 0 ? coverUrls : imageUrl ? [imageUrl] : [];
  const hasCollage = effectiveUrls.length >= 2;

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (!menuItems || menuItems.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      setMenuPosition({ x: e.clientX, y: e.clientY });
      setMenuOpen(true);
    },
    [menuItems],
  );

  const handleMenuOpenChange = useCallback((isOpen: boolean) => {
    setMenuOpen(isOpen);
    if (!isOpen) setMenuPosition(null);
  }, []);

  const cardContent = (
    <>
      <div
        className={`relative aspect-square w-full overflow-hidden bg-border-alpha-14 ${
          variant === "artist" ? "rounded-full" : "rounded-md"
        } flex items-center justify-center`}
      >
        <PlaylistArtwork
          editable={false}
          enabled={
            variant !== "artist" &&
            playlistId !== "likes" &&
            playlistId !== "downloads"
          }
          playlistKey={
            href
              ? (new URLSearchParams(href.split("?")[1] ?? "").get("id") ??
                href)
              : title
          }
        >
          {effectiveUrls.length > 0 ? (
            hasCollage ? (
              <CoverCollage urls={effectiveUrls} title={title} />
            ) : (
              <CoverImage
                src={effectiveUrls[0]}
                alt={title}
                fill
                sizes="(max-width: 768px) 50vw, (max-width: 1200px) 25vw, 16vw"
                className="object-cover transition-all duration-300 group-hover:brightness-[1.15]"
                draggable={false}
                unoptimized
              />
            )
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <PlaylistFill
                size={32}
                color="var(--color-border-alpha-33)"
                className="text-border-alpha-33"
              />
            </div>
          )}
        </PlaylistArtwork>
      </div>
      <div
        className={`flex flex-col ${
          variant === "artist" ? "items-center text-center" : ""
        }`}
      >
        <span className="truncate text-[14px] font-[500] text-text-primary">
          {title}
        </span>
        <span className="flex min-w-0 items-center gap-[5px] text-[13px] text-text-tertiary">
          {badge}
          <span className="truncate">{author}</span>
        </span>
        {trackCount !== undefined && (
          <span className="text-xs text-text-tertiary">
            {trackCount}
            <UiText id="fc2b7585f3f9" />
          </span>
        )}
      </div>
    </>
  );

  const menu =
    menuItems && menuItems.length > 0 ? (
      <DropdownMenu
        trigger={<span />}
        items={menuItems}
        open={menuOpen}
        onOpenChange={handleMenuOpenChange}
        position={menuPosition}
      />
    ) : null;

  if (href) {
    return (
      <div onContextMenu={handleContextMenu} className="relative group">
        <Link
          to={href}
          state={linkState}
          onPointerDown={onPointerDown}
          className={`group flex flex-col gap-[8px] no-underline ${className}`}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
        >
          {cardContent}
        </Link>
        {hoverActions}
        {menu}
      </div>
    );
  }

  if (onClick) {
    return (
      <div onContextMenu={handleContextMenu} className="relative group">
        <button
          type="button"
          onClick={onClick}
          className={`group flex flex-col gap-[8px] text-left border-0 bg-transparent p-0 w-full cursor-pointer transition-transform active:scale-[0.98] ${className}`}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
        >
          {cardContent}
        </button>
        {hoverActions}
        {menu}
      </div>
    );
  }

  return (
    <div onContextMenu={handleContextMenu} className="relative group">
      <div
        className={`group flex flex-col gap-[8px] ${className}`}
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
      >
        {cardContent}
      </div>
      {hoverActions}
      {menu}
    </div>
  );
}

export default memo(PlaylistCard);
