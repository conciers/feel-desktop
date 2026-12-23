import { invoke, isNative } from "./host";
import { toBase64 } from "./netProxy";

const CHUNK = 512 * 1024;

async function save(href: string, name: string): Promise<void> {
  const blob = await (await fetch(href)).blob();
  const id = crypto.randomUUID();
  await invoke("file.open", { id, name, mime: blob.type });
  for (let start = 0; start < blob.size; start += CHUNK) {
    const part = await blob.slice(start, start + CHUNK).arrayBuffer();
    await invoke("file.write", { id, data: toBase64(new Uint8Array(part)) });
  }
  await invoke("file.close", { id });
}

/** a webview drops blob downloads, so `<a download>` goes to the Downloads folder */
export function installFileSaver(): void {
  if (!isNative()) return;
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (!this.download || !this.href.startsWith("blob:"))
      return click.call(this);
    void save(this.href, this.download).catch((error) =>
      console.error("[files] saving failed:", error),
    );
  };
}
