import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useOnboarding } from "@/features/onboarding/onboardingStore";
import { useTranslation } from "@/languages";
import {
  authErrorMessage,
  getAuthErrorCode,
  useAuthStore,
} from "../store/authStore";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

export type AuthMode = "login" | "register";

/** sign in and the two step registration, without any opinion on how it looks */
export function useAuthForm() {
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const register = useAuthStore((state) => state.register);
  const { t } = useTranslation();
  const [mode, setMode] = useState<AuthMode>("login");
  const [registerStep, setRegisterStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  /** the server knows no account with this email and password */
  const [unknownLogin, setUnknownLogin] = useState(false);
  const [errorField, setErrorField] = useState<
    "username" | "displayName" | null
  >(null);

  const selectMode = (next: AuthMode) => {
    if (submitting || next === mode) return;
    setMode(next);
    setRegisterStep(1);
    setError("");
    setConfirmPassword("");
  };

  const resolveErrorMessage = (nextError: unknown): string => {
    const code = getAuthErrorCode(nextError);
    if (code === "server_unavailable")
      return t("login.errors.server_unavailable");
    if (code === "server_error") return t("login.errors.server_error");
    if (code === "invalid_credentials")
      return t("login.errors.invalid_credentials");
    if (code === "email_already_used")
      return t("login.errors.email_already_used");
    if (code === "username_taken") return t("login.errors.username_taken");
    if (code === "invalid_username") return t("login.errors.username_invalid");
    if (code === "invalid_input")
      return t("login.errors.display_name_required");
    return authErrorMessage(nextError);
  };

  const handleStep1Continue = () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(normalizedEmail)) {
      setError(t("login.errors.email_invalid"));
      return;
    }
    if (password.length < 8) {
      setError(t("login.errors.password_min_8"));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("login.errors.password_mismatch"));
      return;
    }
    setError("");

    // Provide friendly suggestions from email prefix if fields are empty
    if (!username) {
      const autoHandle = normalizedEmail
        .split("@")[0]
        ?.replace(/[^a-z0-9_]/g, "")
        .slice(0, 30);
      if (autoHandle && autoHandle.length >= 3) {
        setUsername(autoHandle);
      }
    }
    if (!displayName) {
      const autoName = normalizedEmail.split("@")[0];
      if (autoName) {
        setDisplayName(autoName);
      }
    }

    setRegisterStep(2);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setErrorField(null);
    setUnknownLogin(false);

    if (mode === "login") {
      const normalizedEmail = email.trim().toLowerCase();
      if (!EMAIL_RE.test(normalizedEmail)) {
        setError(t("login.errors.email_invalid"));
        return;
      }
      if (password.length < 8) {
        setError(t("login.errors.password_min_8"));
        return;
      }
      setSubmitting(true);
      setError("");
      try {
        await login(normalizedEmail, password);
        navigate("/", { replace: true });
      } catch (nextError) {
        setUnknownLogin(getAuthErrorCode(nextError) === "invalid_credentials");
        setError(resolveErrorMessage(nextError));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // mode === "register"
    if (registerStep === 1) {
      handleStep1Continue();
      return;
    }

    // registerStep === 2
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim().toLowerCase();
    const cleanDisplayName = displayName.trim();

    if (!USERNAME_RE.test(normalizedUsername)) {
      setErrorField("username");
      setError(t("login.errors.username_invalid"));
      return;
    }
    if (!cleanDisplayName) {
      setErrorField("displayName");
      setError(t("login.errors.display_name_required"));
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await register(
        normalizedEmail,
        password,
        normalizedUsername,
        cleanDisplayName,
      );
      useOnboarding.getState().startTour();
      navigate("/", { replace: true });
    } catch (nextError) {
      const code = getAuthErrorCode(nextError);
      if (code === "email_already_used") {
        setRegisterStep(1);
        setError(t("login.errors.email_already_used"));
      } else {
        if (code === "username_taken" || code === "invalid_username")
          setErrorField("username");
        if (code === "invalid_input") setErrorField("displayName");
        setError(resolveErrorMessage(nextError));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const heading =
    mode === "login"
      ? t("login.auth_title_login")
      : registerStep === 1
        ? t("login.auth_title_register")
        : t("login.profile_setup_title");
  const subheading =
    mode === "login"
      ? t("login.auth_subtitle_login")
      : registerStep === 1
        ? t("login.auth_subtitle_register")
        : t("login.profile_setup_subtitle");

  const typed =
    <T>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      if (error) setError("");
    };

  return {
    mode,
    registerStep,
    email,
    setEmail: typed(setEmail),
    username,
    setUsername: typed((value: string) =>
      setUsername(value.toLowerCase().replace(/[^a-z0-9_]/g, "")),
    ),
    displayName,
    setDisplayName: typed(setDisplayName),
    password,
    setPassword: typed(setPassword),
    confirmPassword,
    setConfirmPassword: typed(setConfirmPassword),
    submitting,
    error,
    errorField,
    unknownLogin: mode === "login" && Boolean(error) && unknownLogin,
    heading,
    subheading,
    selectMode,
    goBack: () => {
      setError("");
      setRegisterStep(1);
    },
    submit,
  };
}
