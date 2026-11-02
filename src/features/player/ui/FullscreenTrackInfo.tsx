import { useEffect, useState } from "react";
import { api, mediaUrl } from "@/shared/api";
import { useCallback, useRef } from "react";
import { useLocation } from "react-router-dom";
import {
  useIsTrackLiked,
  useLikeTrack,
  useUnlikeTrack,
} from "@/features/library/hooks";
import { ArtistLink } from "@/features/artist";
import { isLocalTrackId } from "@/shared/media/local";
import { useTranslation } from "@/languages";
import { usePlayerStore } from "../store/playerStore";
import { LikeMorphIcon } from "./LikeMorphIcon";

interface FullscreenTrackInfoProps {
  onClose?: () => void;
  actionOnly?: boolean;
}

export function FullscreenTrackInfo({
  onClose,
  actionOnly = false,
}: FullscreenTrackInfoProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const track = usePlayerStore((s) => s.currentTrack);

  const isLocal = isLocalTrackId(track?.id);
  const isLiked = useIsTrackLiked(track?.id);
  const likeMutation = useLikeTrack();
  const unlikeMutation = useUnlikeTrack();
  const togglingRef = useRef(false);

  const handleLikeToggle = useCallback(() => {
    if (!track || togglingRef.current) return;
    togglingRef.current = true;
    const onSettled = () => {
      togglingRef.current = false;
    };
    if (isLiked) {
      unlikeMutation.mutate(track.id, { onSettled });
    } else {
      likeMutation.mutate(track.id, { onSettled });
    }
  }, [track, isLiked, likeMutation, unlikeMutation]);

  const [artistImage, setArtistImage] = useState("");
  const artistId = track?.artistId || track?.artistList?.[0]?.id;
  useEffect(() => {
    let live = true;
    setArtistImage("");
    if (artistId && !actionOnly)
      void api
        .getArtistImage(artistId)
        .then((url) => {
          if (live) setArtistImage(url ? mediaUrl(url) : "");
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [artistId]);
  if (actionOnly)
    return !isLocal ? (
      <button
        type="button"
        aria-label={isLiked ? t("common.unlike") : t("common.like")}
        aria-pressed={isLiked}
        data-feel-heart
        onClick={handleLikeToggle}
        className="fullscreen-controls absolute bottom-4 right-4 z-20 grid h-10 w-10 place-items-center rounded-full border-0 bg-black/35 backdrop-blur-xl text-white cursor-pointer hover:bg-black/50 active:scale-95"
      >
        <LikeMorphIcon liked={Boolean(isLiked)} size={20} />
      </button>
    ) : null;
  return (
    <div className="relative flex w-full min-w-0 items-center justify-center gap-[12px] text-center px-12">
      <div className="flex min-w-0 flex-1 flex-col items-center gap-[4px]">
        <p
          title={track?.title}
          className="font-montserrat m-0 w-full min-w-0 line-clamp-2 break-words text-[clamp(18px,2.2vw,28px)] font-[600] leading-[1.2] tracking-[-0.01em] text-white"
        >
          {track?.title || ""}
        </p>
        <p className="font-montserrat m-0 flex min-w-0 items-center gap-[6px] text-[14px] font-[500] text-white/70 leading-snug">
          {track?.explicit && (
            <span className="font-montserrat inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] bg-[#303030]/70 text-[10px] font-[700] leading-none text-white">
              <span className="[text-box:trim-both_cap_alphabetic]">E</span>
            </span>
          )}
          {artistImage && (
            <img
              src={artistImage}
              alt=""
              className="h-6 w-6 rounded-full object-cover shrink-0"
            />
          )}
          <ArtistLink
            name={track?.artists || ""}
            artistId={track?.artistId}
            artistList={track?.artistList}
            plain={isLocal}
            onNavigate={() => {
              if (location.pathname !== "/player") onClose?.();
            }}
            className="truncate text-white/70"
          />
        </p>
      </div>
    </div>
  );
}
