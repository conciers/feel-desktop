import { UiText } from "@/languages/UiText";
import { MenuSelect } from "@/shared/ui";
import { useTranslation, LOCALE_OPTIONS } from "@/languages";
import logo from "@/assets/logo.svg";

export interface LoginBrandPanelProps {
  title: string;
  subtitle: string;
}

export function LoginBrandPanel({ title, subtitle }: LoginBrandPanelProps) {
  const { locale, setLocale, t } = useTranslation();
  return (
    <header className="flex flex-col items-center text-center">
      <div className="mb-8 flex items-center gap-2.5">
        <img
          src={logo}
          alt=""
          aria-hidden="true"
          width={32}
          height={28}
          draggable={false}
          className="h-7 w-8 select-none object-contain"
        />
        <span className="text-xl font-semibold tracking-[-0.04em] text-white">
          <UiText id="6b8eb59e0f1b" />
        </span>
      </div>
      <h1
        className="m-0 text-[28px] font-semibold leading-tight tracking-[-0.04em] text-white"
        style={{ textWrap: "balance" }}
      >
        {title}
      </h1>
      <p className="mb-0 mt-3 max-w-[320px] text-[13px] leading-relaxed text-white/45">
        {subtitle}
      </p>
      <div className="mt-5">
        <MenuSelect
          options={LOCALE_OPTIONS}
          value={locale}
          onChange={setLocale}
          align="start"
          className="auth-language min-w-[118px]"
          aria-label={t("login.select_language")}
        />
      </div>
    </header>
  );
}
export default LoginBrandPanel;
