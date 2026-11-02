export const braccatoThemeCss = `
.blyrics-container {
  --blyrics-font-family: var(--font-montserrat-family), system-ui, sans-serif;
  --blyrics-font-size: 2rem;
  --blyrics-font-weight: 600;
  --blyrics-line-height: 1.4;
  --blyrics-padding: 1.25rem;
  --blyrics-glow-color: transparent;
  --blyrics-highlight-color: white;
  --blyrics-scale: 1;
  --blyrics-animate-word-wobble: 1;
  --blyrics-letter-wave-transform: translateY(-0.04em);
  --blyrics-letter-wave-settle: translateY(-0.01em);
  --blyrics-letter-wave-emphasis-scale: 1.06;
  --blyrics-wobble-duration: 0s;
  --blyrics-word-wobble-transform-from: none;
  --blyrics-word-wobble-transform-peak: none;
  --blyrics-word-wobble-transform-settle: none;
  --blyrics-word-wobble-transform-to: none;
}

.blyrics-container > div {
  transform: none !important;
  overflow-wrap: anywhere;
  max-width: 100%;
}

.blyrics-container > div:hover {
  transform: none !important;
}

.blyrics-background-lyric {
  font-size: 0.9em;
}

.blyrics--word,
.blyrics--word::after,
.blyrics-word-highlight {
  --blyrics-glow-color: transparent;
  --blyrics-highlight-color: white;
  transform: none !important;
}

.blyrics--word[data-long-word],
.blyrics--word[data-long-word]::after,
.blyrics--word[data-long-word] > .blyrics-word-highlight {
  --blyrics-glow-color: color(display-p3 1 1 1 / 1);
  --blyrics-highlight-color: color(display-p3 1 1 1 / 1);
  transform: none !important;
}

/* Keep the renderer's gap timings but replace its note-shaped SVG. */
.blyrics--instrumental-icon { display: none !important; }
.blyrics--instrumental::before {
  content: "● ● ●";
  display: inline-block;
  font-size: .55em;
  letter-spacing: .12em;
  line-height: 1.8;
  color: transparent;
  background: linear-gradient(90deg, #ffffff50, #fff, #ffffff50);
  background-size: 200% 100%;
  background-clip: text;
  -webkit-background-clip: text;
  animation: feel-lyric-dots 1.2s linear infinite;
}
@keyframes feel-lyric-dots { from { background-position: 200% 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) { .blyrics--instrumental::before { animation: none; color: #ffffffb3; } }
`;
