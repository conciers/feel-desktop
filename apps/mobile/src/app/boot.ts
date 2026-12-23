let revealed = false;

/**
 * The boot screen stays up until the first real screen has painted. Whoever
 * that is (the app for a signed in account, login for everyone else) calls
 * this, so the wrong one is never visible in between.
 */
export function revealApp(): void {
  if (revealed) return;
  revealed = true;
  const boot = document.getElementById("feel-boot");
  if (!boot) return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      boot.dataset.done = "";
      setTimeout(() => boot.remove(), 500);
    }),
  );
}
