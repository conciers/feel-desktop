export const PLAYER_GLASS_SURFACE = "backdrop-blur-[48px] backdrop-saturate-150";

export function playerGlassSurfaceStyle(isLight: boolean, opacity: number) {
  return {
    backgroundColor: `rgba(${isLight ? "245,245,247" : "12,12,12"},${opacity / 100})`,
  };
}
