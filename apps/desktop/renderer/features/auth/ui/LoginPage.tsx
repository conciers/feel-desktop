import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeftLine } from "@mingcute/react";
import WindowControls from "@/features/navigation/ui/WindowControls";
import { useWindowState } from "@/features/navigation/hooks/useWindowState";
import { useOnboarding } from "@/features/onboarding/onboardingStore";
import { LOCALE_OPTIONS, useTranslation } from "@/languages";
import { APP_VERSION } from "@/shared/config/version";
import { cn } from "@/shared/lib";
import MenuSelect from "@/shared/ui/MenuSelect";
import { useAuthForm } from "../hooks/useAuthForm";
import { useAuthStore } from "../store/authStore";
import { AuthField } from "./AuthField";
import { FeelMark, MARK_LIFT, MARK_SIZE, bloom } from "./FeelMark";
import { hasDeparture, land } from "./LogoutFlight";
import "./login.css";

const EASE = [0.22, 1, 0.36, 1] as const;
const CSS_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/** comes up once the greeting is over, one part after the other */
function Rise({
  index,
  shown,
  wait = 0,
  className,
  children,
}: {
  index: number;
  shown: boolean;
  /** seconds more before it comes */
  wait?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 26 }}
      animate={shown ? { opacity: 1, y: 0 } : { opacity: 0, y: 26 }}
      transition={{
        duration: 0.6,
        ease: EASE,
        delay: 0.18 + wait + index * 0.07,
      }}
    >
      {children}
    </motion.div>
  );
}

function Unfold({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.28, ease: EASE }}
      className="feel-login-unfold"
    >
      {children}
    </motion.div>
  );
}

function ErrorText({ children }: { children: string }) {
  return (
    <p id="auth-form-error" role="alert" className="feel-login-error">
      {children}
    </p>
  );
}

export default function LoginPage() {
  const { isEdgeToEdge } = useWindowState();
  const { t, locale, setLocale } = useTranslation();
  const introDone = useOnboarding((state) => state.introDone);
  const form = useAuthForm();
  const { mode, registerStep, error, errorField, submitting } = form;
  const frame = useRef<HTMLElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  // after logging out the logo lands first
  const [wait] = useState(() => (hasDeparture() ? 0.42 : 0));
  const [tries, setTries] = useState(0);
  const [failures, setFailures] = useState(0);
  /** which way the fields slide: 1 forward, -1 back */
  const direction = useRef(1);
  const isProfileStep = mode === "register" && registerStep === 2;

  // the mark waits in the middle, where the greeting leaves it, and flies to its place
  useLayoutEffect(() => {
    const element = mark.current;
    const box = frame.current?.getBoundingClientRect();
    if (!element || !box || !frame.current) return;
    if (introDone && land(frame.current, element)) return;
    const own = element.getBoundingClientRect();
    const x = box.x + box.width / 2 - (own.x + own.width / 2);
    const y = box.y + box.height / 2 - MARK_LIFT - (own.y + own.height / 2);
    const away = `translate(${x}px, ${y}px)`;
    if (!introDone) {
      element.style.transform = away;
      return () => {
        element.style.transform = "";
      };
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const flight = element.animate?.([{ transform: away }, {}], {
      duration: 900,
      easing: CSS_EASE,
    });
    return () => flight?.cancel();
  }, [introDone]);

  // counts every try, the same mistake twice shakes twice
  useEffect(() => {
    if (tries && error) setFailures(tries);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tries]);

  // this screen is gone the moment the account is there, the light covers that
  useEffect(
    () =>
      useAuthStore.subscribe((state, previous) => {
        if (
          state.status === "authenticated" &&
          previous.status !== state.status &&
          mark.current &&
          frame.current
        )
          bloom(mark.current, frame.current);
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

  return (
    <main
      ref={frame}
      data-theme="dark"
      style={{ colorScheme: "dark" }}
      className={cn(
        "feel-login",
        isEdgeToEdge
          ? "rounded-none border-0"
          : "rounded-5xl border border-border-primary",
      )}
    >
      <span
        aria-hidden="true"
        className="feel-login-horizon"
        data-busy={submitting || undefined}
      />
      <WindowControls variant="glass" isFullscreen />

      <div className="feel-login-page">
        <section className="feel-login-hero">
          <FeelMark
            ref={mark}
            size={MARK_SIZE}
            pulse={typed}
            shake={failures}
            busy={submitting}
          />
          <Rise
            index={0}
            shown={introDone}
            wait={wait}
            className="feel-login-words"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={isProfileStep ? "profile" : mode}
                initial={{ opacity: 0, y: 14, filter: "blur(8px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -12, filter: "blur(8px)" }}
                transition={{ duration: 0.24, ease: EASE }}
              >
                <h1>{form.heading}</h1>
                <p>{form.subheading}</p>
              </motion.div>
            </AnimatePresence>
          </Rise>
        </section>

        <form
          noValidate
          onSubmit={(event) => {
            direction.current = 1;
            void form.submit(event).then(() => setTries((count) => count + 1));
          }}
        >
          <Rise index={1} shown={introDone} wait={wait}>
            <div className="feel-login-tabs" data-mode={mode}>
              {(["login", "register"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={mode === id}
                  disabled={submitting}
                  onClick={() => {
                    direction.current = id === "register" ? 1 : -1;
                    form.selectMode(id);
                  }}
                >
                  {t(
                    id === "login"
                      ? "login.btn_sign_in"
                      : "login.btn_create_account",
                  )}
                </button>
              ))}
            </div>
          </Rise>

          <Rise
            index={2}
            shown={introDone}
            wait={wait}
            className="feel-login-steps"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={isProfileStep ? "profile" : "account"}
                initial={{ opacity: 0, x: 46 * direction.current }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -46 * direction.current }}
                transition={{ duration: 0.3, ease: EASE }}
                className="feel-login-fields"
              >
                {isProfileStep ? (
                  <>
                    <AuthField
                      id="auth-username"
                      label={t("login.label_username")}
                      prefix="@"
                      autoFocus
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoComplete="username"
                      value={form.username}
                      disabled={submitting}
                      error={Boolean(error) && errorField !== "displayName"}
                      aria-describedby={
                        error && errorField !== "displayName"
                          ? "auth-form-error"
                          : "auth-username-hint"
                      }
                      onValue={form.setUsername}
                      note={
                        error && errorField === "username" ? (
                          <ErrorText>{error}</ErrorText>
                        ) : (
                          <p
                            id="auth-username-hint"
                            className="feel-login-hint"
                          >
                            {t("login.username_hint")}
                          </p>
                        )
                      }
                    />
                    <AuthField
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
                    <AuthField
                      id="auth-email"
                      label={t("login.label_email")}
                      type="email"
                      autoFocus
                      autoCapitalize="none"
                      spellCheck={false}
                      autoComplete="email"
                      value={form.email}
                      disabled={submitting}
                      error={Boolean(error)}
                      onValue={form.setEmail}
                    />
                    <AuthField
                      id="auth-password"
                      label={t("login.label_password")}
                      secret
                      autoComplete={
                        mode === "login" ? "current-password" : "new-password"
                      }
                      value={form.password}
                      disabled={submitting}
                      error={Boolean(error)}
                      onValue={form.setPassword}
                    />
                    <AnimatePresence initial={false}>
                      {mode === "register" && (
                        <Unfold key="confirm">
                          <AuthField
                            id="auth-confirm"
                            label={t("login.label_confirm_password")}
                            secret
                            autoComplete="new-password"
                            value={form.confirmPassword}
                            disabled={submitting}
                            error={Boolean(error)}
                            onValue={form.setConfirmPassword}
                          />
                        </Unfold>
                      )}
                    </AnimatePresence>
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </Rise>

          <AnimatePresence initial={false}>
            {error && errorField !== "username" && (
              <Unfold key={error}>
                <ErrorText>{error}</ErrorText>
              </Unfold>
            )}
          </AnimatePresence>

          <Rise
            index={3}
            shown={introDone}
            wait={wait}
            className="feel-login-actions"
          >
            {isProfileStep && (
              <button
                type="button"
                disabled={submitting}
                className="feel-login-back"
                onClick={() => {
                  direction.current = -1;
                  form.goBack();
                }}
              >
                <ArrowLeftLine size={17} />
                {t("login.btn_back")}
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="feel-login-submit"
              data-busy={submitting || undefined}
            >
              <i aria-hidden="true" />
              <span key={action}>{action}</span>
            </button>
          </Rise>
        </form>
      </div>

      <Rise index={4} shown={introDone} wait={wait} className="feel-login-foot">
        <span>Feel {APP_VERSION}</span>
        <MenuSelect
          // the flags come from the network, the very first screen can't count on it
          options={LOCALE_OPTIONS.map(({ value, label }) => ({ value, label }))}
          value={locale}
          onChange={setLocale}
          className="feel-login-language"
          aria-label={t("login.select_language")}
        />
      </Rise>
    </main>
  );
}
