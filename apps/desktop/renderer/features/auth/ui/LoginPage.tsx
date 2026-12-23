import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Button from "@/shared/ui/Button";
import TextInput from "@/shared/ui/TextInput";
import { EyeLine, EyeCloseLine, ArrowLeftLine } from "@mingcute/react";
import WindowControls from "@/features/navigation/ui/WindowControls";
import LoginBrandPanel from "./LoginBrandPanel";
import "./login.css";
import { useWindowState } from "@/features/navigation/hooks/useWindowState";
import { useAuthForm } from "../hooks/useAuthForm";
import { useTranslation } from "@/languages";
import { cn } from "@/shared/lib";

export default function LoginPage() {
  const { isEdgeToEdge } = useWindowState();
  const { t } = useTranslation();
  const {
    mode,
    registerStep,
    email,
    setEmail,
    username,
    setUsername,
    displayName,
    setDisplayName,
    password,
    setPassword,
    confirmPassword,
    setConfirmPassword,
    submitting,
    error,
    errorField,
    heading,
    subheading,
    selectMode,
    goBack,
    submit,
  } = useAuthForm();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  return (
    <main
      data-theme="dark"
      style={{ colorScheme: "dark" }}
      className={cn(
        "feel-auth relative flex h-full w-full items-center justify-center overflow-hidden bg-black",
        isEdgeToEdge
          ? "rounded-none border-0"
          : "rounded-5xl border border-border-primary",
      )}
    >

      <WindowControls variant="glass" isFullscreen />

      <section className="auth-card relative z-10 mx-6 my-auto max-h-[calc(100%-64px)] w-full max-w-[420px] overflow-y-auto rounded-[28px] border-0 bg-transparent p-8">
        <LoginBrandPanel title={heading} subtitle={subheading} />

        <div className="flex w-full flex-col pt-8">
          <div className="flex flex-col pb-6">
            <div className="w-full">
              <div className="auth-tabs flex gap-1 rounded-xl border border-white/[0.07] bg-white/[0.025] p-1">
                {(
                  [
                    { id: "login", label: t("login.btn_sign_in") },
                    { id: "register", label: t("login.btn_create_account") },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectMode(item.id)}
                    aria-pressed={mode === item.id}
                    disabled={submitting}
                    className={`h-[36px] flex-1 cursor-pointer rounded-lg border-none text-[13px] font-[500] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                      mode === item.id
                        ? "bg-white text-black shadow-sm"
                        : "bg-transparent text-white/45 hover:text-white/80"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <form
                noValidate
                onSubmit={submit}
                className="mt-[22px] flex flex-col"
              >
                <AnimatePresence initial={false} mode="wait">
                  {mode === "login" || registerStep === 1 ? (
                    <motion.div
                      key="step-credentials"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{
                        duration: 0.24,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="overflow-hidden flex flex-col"
                    >
                      <label
                        className="mb-[7px] text-[12px] font-[500] text-text-secondary"
                        htmlFor="auth-email"
                      >
                        {t("login.label_email")}
                      </label>
                      <TextInput
                        id="auth-email"
                        autoFocus
                        type="email"
                        inputMode="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        autoComplete="email"
                        placeholder={t("login.placeholder_email")}
                        value={email}
                        hasError={Boolean(error)}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? "auth-form-error" : undefined}
                        onChange={(event) => setEmail(event.target.value)}
                        disabled={submitting}
                      />

                      <label
                        className="mb-[7px] mt-[15px] text-[12px] font-[500] text-text-secondary"
                        htmlFor="auth-password"
                      >
                        {t("login.label_password")}
                      </label>
                      <TextInput
                        id="auth-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete={
                          mode === "login" ? "current-password" : "new-password"
                        }
                        placeholder={
                          mode === "login"
                            ? t("login.placeholder_password")
                            : t("login.placeholder_password_new")
                        }
                        value={password}
                        hasError={Boolean(error)}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? "auth-form-error" : undefined}
                        onChange={(event) => setPassword(event.target.value)}
                        disabled={submitting}
                        rightSlot={
                          <button
                            type="button"
                            aria-label={
                              showPassword
                                ? t("login.hide_password")
                                : t("login.show_password")
                            }
                            onClick={() => setShowPassword((v) => !v)}
                            className="flex h-7 w-7 items-center justify-center rounded-xl text-text-tertiary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-text-secondary cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeCloseLine className="h-4 w-4" />
                            ) : (
                              <EyeLine className="h-4 w-4" />
                            )}
                          </button>
                        }
                      />

                      <AnimatePresence initial={false}>
                        {mode === "register" && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{
                              duration: 0.24,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            className="overflow-hidden"
                          >
                            <label
                              className="mb-[7px] mt-[15px] block text-[12px] font-[500] text-text-secondary"
                              htmlFor="auth-confirm"
                            >
                              {t("login.label_confirm_password")}
                            </label>
                            <TextInput
                              id="auth-confirm"
                              type={showConfirmPassword ? "text" : "password"}
                              autoComplete="new-password"
                              placeholder={t("login.placeholder_confirm")}
                              value={confirmPassword}
                              hasError={Boolean(error)}
                              aria-invalid={Boolean(error)}
                              aria-describedby={
                                error ? "auth-form-error" : undefined
                              }
                              onChange={(event) =>
                                setConfirmPassword(event.target.value)
                              }
                              disabled={submitting}
                              rightSlot={
                                <button
                                  type="button"
                                  aria-label={
                                    showConfirmPassword
                                      ? t("login.hide_password")
                                      : t("login.show_password")
                                  }
                                  onClick={() =>
                                    setShowConfirmPassword((v) => !v)
                                  }
                                  className="flex h-7 w-7 items-center justify-center rounded-xl text-text-tertiary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-text-secondary cursor-pointer"
                                >
                                  {showConfirmPassword ? (
                                    <EyeCloseLine className="h-4 w-4" />
                                  ) : (
                                    <EyeLine className="h-4 w-4" />
                                  )}
                                </button>
                              }
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="step-profile"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{
                        duration: 0.24,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="overflow-hidden flex flex-col"
                    >
                      <label
                        className="mb-[7px] block text-[12px] font-[500] text-text-secondary"
                        htmlFor="auth-username"
                      >
                        {t("login.label_username")}
                      </label>
                      <TextInput
                        id="auth-username"
                        autoFocus
                        type="text"
                        autoCapitalize="none"
                        spellCheck={false}
                        autoComplete="username"
                        placeholder={t("login.placeholder_username")}
                        value={username}
                        icon={
                          <span className="text-[14px] font-medium text-text-tertiary select-none">
                            @
                          </span>
                        }
                        hasError={
                          Boolean(error) && errorField !== "displayName"
                        }
                        aria-invalid={
                          Boolean(error) && errorField !== "displayName"
                        }
                        aria-describedby={
                          error && errorField !== "displayName"
                            ? "auth-form-error"
                            : "auth-username-hint"
                        }
                        onChange={(event) => setUsername(event.target.value)}
                        disabled={submitting}
                      />
                      {error && errorField === "username" ? (
                        <span
                          id="auth-form-error"
                          role="alert"
                          className="mt-1 text-[11px] font-[500] text-accent-primary"
                        >
                          {error}
                        </span>
                      ) : (
                        <span
                          id="auth-username-hint"
                          className="mt-1 text-[11px] text-text-tertiary"
                        >
                          {t("login.username_hint")}
                        </span>
                      )}

                      <label
                        className="mb-[7px] mt-[14px] block text-[12px] font-[500] text-text-secondary"
                        htmlFor="auth-display-name"
                      >
                        {t("login.label_display_name")}
                      </label>
                      <TextInput
                        id="auth-display-name"
                        type="text"
                        autoComplete="name"
                        placeholder={t("login.placeholder_display_name")}
                        value={displayName}
                        hasError={Boolean(error) && errorField !== "username"}
                        aria-invalid={
                          Boolean(error) && errorField !== "username"
                        }
                        aria-describedby={error ? "auth-form-error" : undefined}
                        onChange={(event) =>
                          setDisplayName(event.target.value)
                        }
                        disabled={submitting}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="min-h-[22px] py-[6px]">
                  <AnimatePresence mode="wait" initial={false}>
                    {error && errorField !== "username" && (
                      <motion.p
                        key={error}
                        id="auth-form-error"
                        role="alert"
                        initial={{ opacity: 0, y: -3 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="m-0 text-[12px] font-[500] leading-[1.4] text-accent-primary"
                      >
                        {error}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>

                {/* Submit / Action buttons */}
                <AnimatePresence initial={false}>
                  {mode === "login" ? (
                    <motion.div
                      key="login-footer"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{
                        duration: 0.24,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="overflow-hidden"
                    >
                      <Button
                        type="submit"
                        disabled={submitting}
                        className="mt-[2px] w-full"
                      >
                        {submitting ? (
                          <>
                            <span className="h-[14px] w-[14px] animate-spin rounded-full border-2 border-current border-t-transparent" />
                            <span>{t("login.btn_signing_in")}</span>
                          </>
                        ) : (
                          t("login.btn_sign_in")
                        )}
                      </Button>
                    </motion.div>
                  ) : registerStep === 1 ? (
                    <motion.div
                      key="register-step1-footer"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{
                        duration: 0.24,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="overflow-hidden"
                    >
                      <Button
                        type="submit"
                        disabled={submitting}
                        className="mt-[2px] w-full"
                      >
                        {t("login.btn_continue")}
                      </Button>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="register-step2-footer"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{
                        duration: 0.24,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="overflow-hidden"
                    >
                      <div className="mt-[2px] flex items-center gap-[10px]">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={submitting}
                          onClick={goBack}
                          className="w-[110px] shrink-0"
                        >
                          <ArrowLeftLine className="h-4 w-4" />
                          <span className="relative -left-[1.5px] top-[1px]">
                            {t("login.btn_back")}
                          </span>
                        </Button>
                        <Button
                          type="submit"
                          disabled={submitting}
                          className="flex-1"
                        >
                          {submitting ? (
                            <>
                              <span className="h-[14px] w-[14px] animate-spin rounded-full border-2 border-current border-t-transparent" />
                              <span>{t("login.btn_creating_account")}</span>
                            </>
                          ) : (
                            t("login.btn_create_account")
                          )}
                        </Button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </form>
            </div>
          </div>


        </div>
      </section>
    </main>
  );
}
