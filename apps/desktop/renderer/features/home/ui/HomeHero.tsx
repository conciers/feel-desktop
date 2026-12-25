import "./homeHero.css";

export interface HomeHeroProps {
  greeting: string;
  name: string;
  /** the first covers of the mix, the best one first */
  covers: string[];
  artists: string[];
  /** the song the second card starts from */
  seed?: { title: string; artists: string; coverUrl: string };
  loading?: boolean;
  /** the songs around the seed are on their way */
  busy?: boolean;
  onPlay: () => void;
  onTaste: () => void;
}

function PlayGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="currentColor"
        d="M7 4.9c0-1.2 1.3-2 2.4-1.4l11 6.6c1 .6 1 2.1 0 2.7l-11 6.7C8.3 20.1 7 19.3 7 18.1z"
      />
    </svg>
  );
}

/** the top of Home: a greeting, the mix for today and one built around a song */
export function HomeHero({
  greeting,
  name,
  covers,
  artists,
  seed,
  loading = false,
  busy = false,
  onPlay,
  onTaste,
}: HomeHeroProps) {
  return (
    <section className="home-hero">
      <h1>
        {greeting}, <span>{name}</span>
      </h1>
      {(covers.length > 0 || seed || loading) && (
        <div className="home-hero-cards">
          {covers.length > 0 ? (
            <button type="button" className="home-hero-mix" onClick={onPlay}>
              <img className="home-hero-air" src={covers[0]} alt="" />
              <span className="home-hero-words">
                <strong>For you</strong>
                <small>{artists.join(", ")}</small>
                <span className="home-hero-play">
                  <PlayGlyph />
                  Play
                </span>
              </span>
              <span className="home-hero-fan" data-count={covers.length}>
                {covers.slice(0, 3).map((cover) => (
                  <img key={cover} src={cover} alt="" draggable={false} />
                ))}
              </span>
            </button>
          ) : (
            loading && <div className="home-hero-wait skeleton-shimmer" />
          )}
          {seed ? (
            <button
              type="button"
              className="home-hero-seed"
              disabled={busy}
              onClick={onTaste}
            >
              <img src={seed.coverUrl} alt="" draggable={false} />
              <span className="home-hero-words">
                <strong>{busy ? "Preparing…" : "Taste from this track"}</strong>
                <small>
                  {seed.title}, {seed.artists}
                </small>
              </span>
              <span className="home-hero-round" data-busy={busy || undefined}>
                <PlayGlyph />
              </span>
            </button>
          ) : (
            loading && <div className="home-hero-wait skeleton-shimmer" />
          )}
        </div>
      )}
    </section>
  );
}
