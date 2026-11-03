import { useTranslation } from "./I18nProvider";
import en from "./locales/en.json";
import { flatten } from "./translator";

const labels = new Map(
  Object.entries(flatten(en)).map(([key, value]) => [value, key]),
);

export function useUiLabel() {
  const { t } = useTranslation();
  return (text: string) => {
    const key = labels.get(text);
    return key ? t(key) : text;
  };
}

/** Static interface copy only; never pass user text or catalog metadata here. */
export function UiText({ id }: { id: string }) {
  const { t } = useTranslation();
  return <>{t(`ui.${id}`)}</>;
}
