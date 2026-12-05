import { useCustomMedia } from "@/shared/media/customMedia";
export function ProfileBanner({
  userId,
  preview,
}: {
  userId: string;
  preview?: string;
}) {
  const media = useCustomMedia(`profile-banner-${userId}`);
  if (!preview) return null;
  if (media?.type.startsWith("video/"))
    return (
      <video
        src={media.url}
        autoPlay
        loop
        muted
        playsInline
        className="absolute inset-0 h-full w-full object-cover pointer-events-none"
      />
    );
  return (
    <img
      src={media?.url || preview}
      alt=""
      className="absolute inset-0 h-full w-full object-cover pointer-events-none"
    />
  );
}
