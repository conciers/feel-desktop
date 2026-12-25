import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { EyeCloseLine, EyeLine } from "@mingcute/react";
import { useTranslation } from "@/languages";

export interface AuthFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "onChange" | "prefix"
> {
  id: string;
  label: string;
  prefix?: string;
  /** a password, with a button that shows it */
  secret?: boolean;
  error?: boolean;
  note?: ReactNode;
  onValue: (value: string) => void;
}

/** a field whose label moves up when there is something to read below it */
export function AuthField({
  id,
  label,
  prefix,
  secret = false,
  error = false,
  note,
  onValue,
  ...input
}: AuthFieldProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <div
        className="feel-login-field"
        data-error={error || undefined}
        data-prefix={prefix ? "" : undefined}
      >
        <input
          aria-describedby={error ? "auth-form-error" : undefined}
          {...input}
          id={id}
          type={secret && !visible ? "password" : (input.type ?? "text")}
          placeholder=" "
          aria-invalid={error}
          onChange={(event) => onValue(event.target.value)}
        />
        <label htmlFor={id}>{label}</label>
        {prefix && <span className="feel-login-prefix">{prefix}</span>}
        {secret && (
          <button
            type="button"
            aria-label={
              visible ? t("login.hide_password") : t("login.show_password")
            }
            onClick={() => setVisible((value) => !value)}
          >
            {visible ? <EyeCloseLine size={18} /> : <EyeLine size={18} />}
          </button>
        )}
      </div>
      {note}
    </div>
  );
}
