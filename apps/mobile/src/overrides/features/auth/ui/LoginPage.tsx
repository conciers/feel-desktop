import {
  useEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EyeCloseLine, EyeLine, LeftLine } from "@mingcute/react";
import { useAuthForm } from "@/features/auth/hooks/useAuthForm";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useOnboarding } from "@/features/onboarding/onboardingStore";
import { LOCALE_OPTIONS, useTranslation } from "@/languages";
import { MenuSelect } from "@/shared/ui";
import { cn } from "@/shared/lib";
import { useBack } from "~/app/backStack";
import { revealApp } from "~/app/boot";
import { pressFeedback, tapFeedback } from "~/native/haptics";
import { Aura, bloom } from "~/ui/Aura";
import { EASE } from "~/ui/Sheet";

// the flags come from the network, which the very first screen can't count on
const LANGUAGES = LOCALE_OPTIONS.map(({ value, label }) => ({ value, label }));

function Field({
  id,
  label,
  prefix,
  secret = false,
  error,
  note,
  onValue,
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "prefix"> & {
  id: string;
  label: string;
  prefix?: ReactNode;
  secret?: boolean;
  error?: boolean;
  note?: ReactNode;
  onValue: (value: string) => void;
}) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const filled = Boolean(input.value);
  return (
    <div>
      <div
        className={cn(
          "feel-auth-field relative flex h-[60px] items-center rounded-[19px]",
          error && "has-error",
        )}
      >
        {prefix && (
          <span
            className={cn(
              "pl-[18px] pt-[17px] text-[17px] text-white/45 transition-opacity",
              !filled && "opacity-0",
            )}
          >
            {prefix}
          </span>
        )}
        <input
          {...input}
          id={id}
          type={secret && !visible ? "password" : (input.type ?? "text")}
          placeholder=" "
          aria-invalid={error}
          aria-describedby={error ? "auth-form-error" : undefined}
          onChange={(event) => onValue(event.target.value)}
          className={cn(
            "peer h-full min-w-0 flex-1 border-0 bg-transparent pb-0 pr-[18px] pt-[19px] text-[17px] text-white outline-none",
            prefix ? "pl-[2px]" : "pl-[18px]",
          )}
        />
        <label
          htmlFor={id}
          className="pointer-events-none absolute left-[18px] top-[11px] origin-left text-[12px] font-[500] text-white/50 transition-[transform,color] duration-200 ease-out peer-placeholder-shown:translate-y-[9px] peer-placeholder-shown:scale-[1.38] peer-focus:translate-y-0 peer-focus:scale-100 peer-focus:text-white/75"
        >
          {label}
        </label>
        {secret && (
          <button
            type="button"
            aria-label={
              visible ? t("login.hide_password") : t("login.show_password")
            }
            onClick={() => setVisible((value) => !value)}
            className="grid h-[52px] w-[52px] shrink-0 place-items-center border-0 bg-transparent text-white/50 active:scale-90"
          >
            {visible ? <EyeCloseLine size={20} /> : <EyeLine size={20} />}
          </button>
        )}
      </div>
      {note}
    </div>
  );
}

export default function LoginPage() {
  const { t, locale, setLocale } = useTranslation();
  const form = useAuthForm();
  const introDone = useOnboarding((state) => state.introDone);
  const mark = useRef<HTMLDivElement>(null);
  const [failures, setFailures] = useState(0);
  const { mode, registerStep, error, errorField, submitting } = form;
  const step = mode === "login" ? "login" : `register-${registerStep}`;
  const direction = useRef(1);
  useBack(mode === "register", () => {
    direction.current = -1;
    if (registerStep === 2) form.goBack();
    else form.selectMode("login");
  });

  useEffect(() => revealApp(), []);

  useEffect(() => {
    if (!error) return;
    pressFeedback();
    setFailures((count) => count + 1);
  }, [error]);

  // this screen is gone the moment the account is there, the light covers that
  useEffect(
    () =>
      useAuthStore.subscribe((state, previous) => {
        if (
          state.status !== "authenticated" ||
          previous.status === state.status
        )
          return;
        const box = mark.current?.getBoundingClientRect();
        bloom(box && { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      }),
    [],
  );

  const typed =
    form.email.length +
    form.password.length +
    form.confirmPassword.length +
    form.username.length +
    form.displayName.length;

  const action =
    mode === "login"
      ? submitting
        ? t("login.btn_signing_in")
        : t("login.btn_sign_in")
      : registerStep === 1
        ? t("login.btn_continue")
        : submitting
          ? t("login.btn_creating_account")
          : t("login.btn_create_account");

  const rise = (index: number) => ({
    initial: { opacity: 0, y: 26 },
    animate: introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 26 },
    transition: { duration: 0.6, ease: EASE, delay: 0.18 + index * 0.07 },
  });

  return (
    <main
      data-theme="dark"
      style={{ colorScheme: "dark" }}
      className="feel-auth dark relative flex h-full w-full flex-col overflow-y-auto overflow-x-hidden bg-black text-white"
    >
      <span aria-hidden="true" className="feel-auth-horizon" />
      <motion.div
        {...rise(4)}
        className="absolute right-[14px] top-[calc(var(--safe-top)+10px)] z-10"
      >
        <MenuSelect
          options={LANGUAGES}
          value={locale}
          onChange={setLocale}
          aria-label={t("login.select_language")}
          className="!h-[36px] !rounded-full !bg-white/[0.08] !text-white/75"
        />
      </motion.div>

      <div className="relative flex min-h-[210px] flex-1 flex-col items-center justify-center px-[28px] pb-[10px] pt-[calc(var(--safe-top)+48px)] text-center">
        <motion.div
          ref={mark}
          initial={{ y: "min(24vh, 200px)", scale: 1.05 }}
          animate={introDone ? { y: 0, scale: 1 } : undefined}
          transition={{ duration: 0.85, ease: EASE }}
        >
          <Aura
            size={76}
            pulse={typed}
            shake={failures || null}
            busy={submitting}
          />
        </motion.div>
        <motion.div {...rise(0)} className="mt-[34px] min-h-[92px]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 12, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -10, filter: "blur(8px)" }}
              transition={{ duration: 0.24, ease: EASE }}
            >
              <h1 className="m-0 text-[31px] font-[680] leading-[1.1] tracking-[-0.045em] [text-wrap:balance]">
                {form.heading}
              </h1>
              <p className="mx-auto mb-0 mt-[11px] max-w-[290px] text-[14.5px] leading-relaxed text-white/50">
                {form.subheading}
              </p>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>

      <form
        noValidate
        onSubmit={(event) => {
          tapFeedback();
          direction.current = 1;
          void form.submit(event);
        }}
        className="relative mx-auto w-full max-w-[460px] shrink-0 px-[18px] pb-[calc(var(--safe-bottom)+18px)]"
      >
        <motion.div
          {...rise(1)}
          role="tablist"
          className="relative mb-[14px] flex h-[48px] rounded-[17px] bg-white/[0.06] p-[4px]"
        >
          {(["login", "register"] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              disabled={submitting}
              onClick={() => {
                tapFeedback();
                direction.current = id === "register" ? 1 : -1;
                form.selectMode(id);
              }}
              className={cn(
                "relative flex-1 border-0 bg-transparent text-[14.5px] font-[600] transition-colors duration-200",
                mode === id ? "text-black" : "text-white/55",
              )}
            >
              {mode === id && (
                <motion.span
                  layoutId="auth-tab"
                  className="absolute inset-0 rounded-[13px] bg-white"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative">
                {t(
                  id === "login"
                    ? "login.btn_sign_in"
                    : "login.btn_create_account",
                )}
              </span>
            </button>
          ))}
        </motion.div>

        <motion.div {...rise(2)} className="-mx-[18px] overflow-clip px-[18px]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={
                registerStep === 2 && mode === "register"
                  ? "profile"
                  : "account"
              }
              initial={{ opacity: 0, x: 46 * direction.current }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -46 * direction.current }}
              transition={{ duration: 0.3, ease: EASE }}
              className="flex flex-col gap-[10px]"
            >
              {mode === "register" && registerStep === 2 ? (
                <>
                  <Field
                    id="auth-username"
                    label={t("login.label_username")}
                    prefix="@"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoComplete="username"
                    value={form.username}
                    disabled={submitting}
                    error={Boolean(error) && errorField !== "displayName"}
                    onValue={form.setUsername}
                    note={
                      <p className="mx-[18px] mb-0 mt-[6px] text-[12px] text-white/40">
                        {t("login.username_hint")}
                      </p>
                    }
                  />
                  <Field
                    id="auth-display-name"
                    label={t("login.label_display_name")}
                    autoComplete="name"
                    value={form.displayName}
                    disabled={submitting}
                    error={Boolean(error) && errorField !== "username"}
                    onValue={form.setDisplayName}
                  />
                </>
              ) : (
                <>
                  <Field
                    id="auth-email"
                    label={t("login.label_email")}
                    type="email"
                    inputMode="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    autoComplete="email"
                    enterKeyHint="next"
                    value={form.email}
                    disabled={submitting}
                    error={Boolean(error)}
                    onValue={form.setEmail}
                  />
                  <Field
                    id="auth-password"
                    label={t("login.label_password")}
                    secret
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    enterKeyHint={mode === "login" ? "go" : "next"}
                    value={form.password}
                    disabled={submitting}
                    error={Boolean(error)}
                    onValue={form.setPassword}
                  />
                  <AnimatePresence initial={false}>
                    {mode === "register" && (
                      <motion.div
                        key="confirm"
                        initial={{ height: 0, opacity: 0, marginTop: -10 }}
                        animate={{ height: "auto", opacity: 1, marginTop: 0 }}
                        exit={{ height: 0, opacity: 0, marginTop: -10 }}
                        transition={{ duration: 0.28, ease: EASE }}
                        className="overflow-hidden"
                      >
                        <Field
                          id="auth-confirm"
                          label={t("login.label_confirm_password")}
                          secret
                          autoComplete="new-password"
                          enterKeyHint="next"
                          value={form.confirmPassword}
                          disabled={submitting}
                          error={Boolean(error)}
                          onValue={form.setConfirmPassword}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </motion.div>

        <AnimatePresence initial={false}>
          {error && (
            <motion.p
              key={error}
              id="auth-form-error"
              role="alert"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: EASE }}
              className="m-0 overflow-hidden px-[18px] text-[13.5px] font-[500] leading-[1.4] text-red-400"
            >
              <span className="block pt-[10px]">{error}</span>
            </motion.p>
          )}
        </AnimatePresence>

        <motion.div {...rise(3)} className="mt-[14px] flex gap-[10px]">
          <AnimatePresence initial={false}>
            {mode === "register" && registerStep === 2 && (
              <motion.button
                key="back"
                type="button"
                aria-label={t("login.btn_back")}
                disabled={submitting}
                initial={{ width: 0, opacity: 0, marginRight: -10 }}
                animate={{ width: 58, opacity: 1, marginRight: 0 }}
                exit={{ width: 0, opacity: 0, marginRight: -10 }}
                transition={{ duration: 0.28, ease: EASE }}
                onClick={() => {
                  tapFeedback();
                  direction.current = -1;
                  form.goBack();
                }}
                className="grid h-[58px] shrink-0 place-items-center overflow-hidden rounded-[19px] border-0 bg-white/[0.09] p-0 text-white"
              >
                <LeftLine size={22} />
              </motion.button>
            )}
          </AnimatePresence>
          <motion.button
            type="submit"
            disabled={submitting}
            whileTap={{ scale: 0.975 }}
            className="feel-auth-submit relative h-[58px] min-w-0 flex-1 overflow-hidden rounded-[19px] border-0 bg-white text-[16.5px] font-[650] text-black"
          >
            <span
              aria-hidden="true"
              className={cn("feel-auth-sheen", submitting && "is-busy")}
            />
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={action}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.2, ease: EASE }}
                className="relative block"
              >
                {action}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </motion.div>
      </form>
    </main>
  );
}
