import { useEffect } from "react";
import { useAuthStore } from "../store/authStore";

/** the header keeps a logo of its own, only seen when the sidebar has none */
const LOGOS = [".sidebar-rail-logo img", ".feel-header-logo"];
const FADE_MS = 520;
const FLIGHT_MS = 1150;

interface Departure {
  /** a still picture of the app as it was */
  picture: HTMLElement;
  /** where its logo was, when there was one to see */
  logo: DOMRect | null;
}
let departure: Departure | null = null;

function isCalm(): boolean {
  return (
    document.documentElement.dataset.powerSaving === "on" ||
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
}

function depart(): void {
  const app = document.querySelector(".app-shell-enter")?.parentElement;
  if (!app || isCalm()) return;
  const box = app.getBoundingClientRect();
  const logo =
    LOGOS.map((selector) =>
      app.querySelector(selector)?.getBoundingClientRect(),
    ).find((rect) => rect && rect.width > 0) ?? null;

  const copy = app.cloneNode(true) as HTMLElement;
  // the pictures are loaded, they have to be there with the first frame
  copy.querySelectorAll("img").forEach((image) => {
    image.loading = "eager";
    image.decoding = "sync";
  });
  const picture = document.createElement("div");
  picture.className = "feel-departure";
  picture.inert = true;
  picture.setAttribute("aria-hidden", "true");
  Object.assign(picture.style, {
    left: `${box.x}px`,
    top: `${box.y}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
  picture.append(copy);
  document.body.append(picture);

  // a copy starts at the top of every list
  const before = app.querySelectorAll("*");
  copy.querySelectorAll("*").forEach((element, index) => {
    const { scrollTop, scrollLeft } = before[index];
    if (scrollTop) element.scrollTop = scrollTop;
    if (scrollLeft) element.scrollLeft = scrollLeft;
  });

  const own: Departure = { picture, logo };
  departure = own;
  // nobody came for it
  setTimeout(() => {
    if (departure !== own) return;
    departure = null;
    picture.remove();
  }, 1500);
}

export function hasDeparture(): boolean {
  return departure !== null;
}

/** keeps the last look of the app in the moment someone logs out */
export function LogoutFlight() {
  useEffect(
    () =>
      useAuthStore.subscribe((state, previous) => {
        if (state.status === "anonymous" && previous.status === "authenticated")
          depart();
      }),
    [],
  );
  return null;
}

const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
/** draws back a little, falls, goes a little too far and settles */
const drop = (t: number) => {
  const back = 0.7;
  const past = 1.8;
  return t < 0.5
    ? ((2 * t) ** 2 * ((back + 1) * 2 * t - back)) / 2
    : ((2 * t - 2) ** 2 * ((past + 1) * (2 * t - 2) + past) + 2) / 2;
};

/** the way of the logo as key frames, `from` is its place in the app */
export function flightPath(
  from: { x: number; y: number; scale: number },
  steps = 36,
): Keyframe[] {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const x = from.x * (1 - inOut(t));
    const y = from.y * (1 - drop(t));
    const scale = from.scale + (1 - from.scale) * inOut(t);
    return {
      transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(4)})`,
    };
  });
}

/**
 * The app sinks away behind the login screen and its logo flies to `mark`.
 * Returns false when there is nothing to take over.
 */
export function land(frame: HTMLElement, mark: HTMLElement): boolean {
  const own = departure;
  departure = null;
  if (!own) return false;
  const { picture, logo } = own;

  // it stays outside: inside the login screen it would lose the light colours
  picture.style.zIndex = "-1";
  picture.style.background = "#000";
  picture.style.borderRadius = getComputedStyle(frame).borderRadius;
  frame.style.background = "transparent";
  const gone = () => {
    picture.remove();
    frame.style.background = "";
  };
  const fade = picture.firstElementChild?.animate?.(
    [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: "translateY(26px) scale(0.965)" },
    ],
    { duration: FADE_MS, easing: "cubic-bezier(0.4, 0, 0.6, 1)", fill: "both" },
  );
  if (fade) fade.onfinish = gone;
  else gone();
  frame
    .querySelector(".feel-login-horizon")
    ?.animate?.([{ opacity: 0 }, {}], { duration: FLIGHT_MS });
  if (!logo) return false;
  picture.dataset.logo = "flying";

  const target = mark.getBoundingClientRect();
  mark.animate?.(
    flightPath({
      x: logo.x + logo.width / 2 - (target.x + target.width / 2),
      y: logo.y + logo.height / 2 - (target.y + target.height / 2),
      scale: logo.width / target.width,
    }),
    { duration: FLIGHT_MS },
  );
  mark
    .querySelector(".feel-mark-light")
    ?.animate?.([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, {}], {
      duration: FLIGHT_MS + 250,
    });
  // it leaves a bright app as the dark logo it was there
  if (document.documentElement.dataset.theme === "light")
    mark
      .querySelector("img")
      ?.animate?.(
        [{ filter: "invert(1)" }, { filter: "invert(0)", offset: 0.35 }, {}],
        { duration: FLIGHT_MS },
      );
  return true;
}
