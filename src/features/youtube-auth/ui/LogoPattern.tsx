const FEEL_MARK_PATH = "M5 10C5 4 9 0 14 0C16 0 18 .5 20 2L26 6C27 6.7 28 7 29 7H32C35 7 36 9 35 12L33.5 14.5C32.5 16 31.5 16 30 16H27C26 16 25 15.7 24 15L19 11.5C17 10.2 15.5 12 17 13.5L27 22C28.5 23.5 29.5 24 31 24H36C39 24 40 26 40 29.5C40 33 38 35 35 35H28C25 35 23.5 34 22 32L19 25C18 22 16 23 16 25V29C16 33 14 35 10.5 35C7 35 5 33 5 29Z";

export default function LogoPattern() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 45 35"
      overflow="visible"
      className="pointer-events-none absolute -bottom-[70px] -right-[90px] h-[309px] w-[504px] text-text-primary blur-[8px]"
    >
      <path d={FEEL_MARK_PATH} fill="currentColor" opacity={0.05} />
    </svg>
  );
}
