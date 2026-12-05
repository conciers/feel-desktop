import fs from "node:fs";
const dir = "apps/desktop/renderer/languages/locales";
const flatten = (obj, prefix = "", out = {}) => {
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === "string") out[prefix + key] = value;
    else flatten(value, prefix + key + ".", out);
  }
  return out;
};
const assign = (obj, key, value) => {
  const parts = key.split(".");
  let cursor = obj;
  for (const part of parts.slice(0, -1)) cursor = cursor[part] ??= {};
  cursor[parts.at(-1)] = value;
};
const en = flatten(JSON.parse(fs.readFileSync(`${dir}/en.json`, "utf8")));
const locales = [
  "ru",
  "uk",
  "es",
  "de",
  "it",
  "fr",
  "pl",
  "tr",
  "pt",
  "id",
  "ar",
  "fa",
  "hi",
  "ja",
  "ko",
  "zh",
  "nl",
];
const placeholders = (s) => (s.match(/\{[^{}]+\}/g) ?? []).sort().join("|");
async function translate(values, locale, attempt = 0) {
  const tokens = [];
  const protect = (s) =>
    s
      .replace(
        /\{[^{}]+\}|\b(?:Feel|YouTube|Spotify|Discord|Genius|LRCLIB|Apple Music|SoundCloud)\b/g,
        (value) => {
          const token = `ZXQ${tokens.length}QXZ`;
          tokens.push(value);
          return token;
        },
      )
      .replaceAll("\n", " ZXQNEWLINEQXZ ");
  const input = values.map(protect).join("\n");
  try {
    const url = new URL("https://translate.googleapis.com/translate_a/single");
    for (const [key, value] of Object.entries({
      client: "gtx",
      sl: "en",
      tl: locale,
      dt: "t",
      q: input,
    }))
      url.searchParams.set(key, value);
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const json = await response.json();
    const result = json[0]
      .map((row) => row[0])
      .join("")
      .split("\n")
      .map((s) =>
        s
          .replace(/ZXQ\s*(\d+)\s*QXZ/gi, (_, n) => tokens[Number(n)] ?? "")
          .replace(/\s*ZXQNEWLINEQXZ\s*/g, "\n"),
      );
    if (
      result.length !== values.length ||
      result.some(
        (s, i) =>
          !s.trim() ||
          placeholders(s) !== placeholders(values[i]) ||
          /ZXQ/i.test(s),
      )
    ) {
      if (values.length > 1) {
        const middle = Math.ceil(values.length / 2);
        return [
          ...(await translate(values.slice(0, middle), locale)),
          ...(await translate(values.slice(middle), locale)),
        ];
      }
      throw new Error("Translation formatting mismatch");
    }
    return result;
  } catch (error) {
    if (attempt >= 4) throw error;
    await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    return translate(values, locale, attempt + 1);
  }
}
const queue = [...locales];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let locale; (locale = queue.shift());) {
      const file = `${dir}/${locale}.json`;
      const data = fs.existsSync(file)
        ? JSON.parse(fs.readFileSync(file, "utf8"))
        : {};
      const old = flatten(data);
      const pending = Object.entries(en).filter(
        ([key, value]) =>
          !old[key] ||
          placeholders(old[key]) !== placeholders(value) ||
          (old[key] === value &&
            /[a-z]{3}/i.test(value) &&
            !/^(Feel|YouTube|Spotify|Discord|Genius|LRCLIB|MP3|MP4|URL|API|ID|Hi-Fi|OK)$/i.test(
              value,
            )),
      );
      for (let offset = 0; offset < pending.length;) {
        const batch = [];
        let size = 0;
        while (offset < pending.length && batch.length < 24 && size < 2000) {
          const entry = pending[offset++];
          batch.push(entry);
          size += entry[1].length;
        }
        const result = await translate(
          batch.map((x) => x[1]),
          locale,
        );
        batch.forEach(([key], i) => assign(data, key, result[i]));
        fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
        console.log(`${locale}: ${offset}/${pending.length}`);
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    }
  }),
);
