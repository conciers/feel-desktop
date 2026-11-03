import { useUiLabel } from "@/languages/UiText";
import { UiText } from "@/languages/UiText";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { UserAvatar } from "@/shared/ui/UserAvatar";
import { useAuthStore } from "@/features/auth/store/authStore";
import { changeCredentials } from "@/features/auth/api/credentials";
const field =
  "w-full rounded-xl border border-white/10 bg-black/15 px-4 py-3 text-text-primary outline-none focus:border-white/35 transition-colors";
export function SignInPanel() {
  const uiLabel = useUiLabel();

  const user = useAuthStore((s) => s.user);
  const [editing, setEditing] = useState<"email" | "password" | null>(null),
    [email, setEmail] = useState(user?.email || ""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [current, setCurrent] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  if (!user) return null;
  const open = (mode: "email" | "password") => {
    setEditing(mode);
    setEmail(user.email || "");
    setCurrent("");
    setPassword("");
    setConfirm("");
    setError("");
    setMessage("");
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (
      editing === "password" &&
      (password.length < 8 || password.length > 256)
    ) {
      setError("Use a password of 8–256 characters.");
      return;
    }
    if (editing === "password" && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const updated = await changeCredentials({
        currentPassword: current,
        ...(editing === "email"
          ? { email: email.trim() }
          : { newPassword: password }),
      });
      useAuthStore.setState({ user: updated });
      setMessage(
        editing === "email"
          ? "Email updated. Other sessions have been signed out."
          : "Password updated. Other sessions have been signed out.",
      );
      setEditing(null);
      setCurrent("");
      setPassword("");
      setConfirm("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save changes.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-white/10 bg-white/[.04] p-6 flex items-center gap-4">
        <UserAvatar user={user} size={56} />
        <div className="min-w-0">
          <h3 className="m-0 text-xl font-semibold text-text-primary">
            {user.displayName || user.username}
          </h3>
          <p className="mt-1 mb-0 text-sm text-text-secondary">
            @{user.username}
          </p>
        </div>
        <span className="ml-auto rounded-full bg-emerald-400/10 text-emerald-300 px-3 py-1 text-xs">
          <UiText id="1b6c524ffb71" />
        </span>
      </div>
      {(["email", "password"] as const).map((mode) => (
        <section key={mode} className="group rounded-2xl bg-white/[.04] p-5">
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <span className="block text-xs text-text-secondary mb-2">
                {mode === "email"
                  ? uiLabel("Email address")
                  : uiLabel("Password")}
              </span>
              <p
                className={
                  mode === "password"
                    ? "m-0 text-text-primary tracking-widest"
                    : "m-0 text-text-primary break-all"
                }
              >
                {mode === "email"
                  ? user.email || uiLabel("Not available")
                  : "••••••••••••"}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              aria-label={mode === "email" ? "Edit email" : "Edit password"}
              onClick={() => open(mode)}
              className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 transition-all duration-150 rounded-xl bg-white/10 px-4 py-2 text-sm text-text-primary border-0 cursor-pointer hover:bg-white/15"
            >
              <UiText id="5301648dcf6b" />
            </button>
          </div>
          <AnimatePresence initial={false}>
            {editing === mode && (
              <motion.form
                key={mode}
                initial={{ height: 0, opacity: 0, y: -4 }}
                animate={{ height: "auto", opacity: 1, y: 0 }}
                exit={{ height: 0, opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
                onSubmit={save}
              >
                <div className="pt-5 flex flex-col gap-3">
                  {mode === "email" ? (
                    <label className="text-xs text-text-secondary">
                      <UiText id="b07e22b0ea81" />
                      <input
                        autoFocus
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={field + " mt-2"}
                      />
                    </label>
                  ) : (
                    <>
                      <label className="text-xs text-text-secondary">
                        <UiText id="d850ee188c7c" />
                        <input
                          autoFocus
                          type="password"
                          required
                          minLength={8}
                          maxLength={256}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className={field + " mt-2"}
                        />
                      </label>
                      <label className="text-xs text-text-secondary">
                        <UiText id="f85039fd8e49" />
                        <input
                          type="password"
                          required
                          autoComplete="new-password"
                          value={confirm}
                          onChange={(e) => setConfirm(e.target.value)}
                          className={field + " mt-2"}
                        />
                      </label>
                    </>
                  )}
                  <label className="text-xs text-text-secondary">
                    <UiText id="19dff4dad0a7" />
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={current}
                      onChange={(e) => setCurrent(e.target.value)}
                      className={field + " mt-2"}
                    />
                  </label>
                  <p className="m-0 text-xs text-text-secondary">
                    <UiText id="6181a1532cac" />
                  </p>
                  {error && (
                    <p role="alert" className="m-0 text-sm text-red-400">
                      {error}
                    </p>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEditing(null);
                        setCurrent("");
                        setPassword("");
                        setConfirm("");
                      }}
                      className="rounded-full px-4 py-2 border-0 bg-white/5 text-text-secondary cursor-pointer"
                    >
                      <UiText id="77dfd2135f4d" />
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-full px-5 py-2 border-0 bg-text-primary text-bg-primary cursor-pointer disabled:opacity-40"
                    >
                      {busy ? uiLabel("Saving…") : uiLabel("Save changes")}
                    </button>
                  </div>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </section>
      ))}
      {message && (
        <p role="status" className="px-1 text-sm text-emerald-300">
          {message}
        </p>
      )}
      <p className="px-1 text-sm text-text-secondary">
        <UiText id="4b30f4fd0598" />
      </p>
    </div>
  );
}
