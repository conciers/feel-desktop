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

/* Three fixed circles, shaded like the reference; pause preserves their phase. */
.blyrics--instrumental-icon { display: none !important; }
.blyrics--instrumental::before {
  content: "";
  display: inline-block;
  width: 12px;
  height: 12px;
  margin-inline-end: 44px;
  border-radius: 50%;
  background-color: #ffffff59;
  box-shadow: 22px 0 #ffffffa6, 44px 0 #fffffff2;
  animation: feel-lyric-dots 1.5s ease-in-out infinite;
  animation-play-state: paused;
}
.blyrics--instrumental[data-feel-dots-active="true"]::before { animation-play-state: var(--feel-dots-play-state, paused); }
@keyframes feel-lyric-dots {
  0%, 100% { background-color: #ffffff59; box-shadow: 22px 0 #ffffffa6, 44px 0 #fffffff2; }
  33.33% { background-color: #fffffff2; box-shadow: 22px 0 #ffffff59, 44px 0 #ffffffa6; }
  66.67% { background-color: #ffffffa6; box-shadow: 22px 0 #fffffff2, 44px 0 #ffffff59; }
}
@media (prefers-reduced-motion: reduce) { .blyrics--instrumental::before { animation: none; } }
`;
