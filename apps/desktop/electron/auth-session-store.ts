import fs from "node:fs";
import path from "node:path";
import {
  AuthSessionCore,
  describeError,
  isStoredAuthSession,
  type AuthSessionStoreDeps,
  type SessionStorage,
  type StoredAuthSession,
} from "./auth-session-core";

export {
  isStoredAuthSession,
  isTrustedApiBase,
  type AuthRefreshOutcome,
  type AuthRefreshResult,
  type AuthSessionListener,
  type AuthSessionStoreDeps,
  type StoredAuthSession,
} from "./auth-session-core";

export type SessionCipher = {
  available: () => boolean;
  encrypt: (plain: string) => Buffer;
  decrypt: (data: Buffer) => string;
};

class EncryptedSessionFile implements SessionStorage {
  constructor(
    private readonly filePath: string,
    private readonly cipher: SessionCipher,
  ) {}

  read(): StoredAuthSession | null {
    let raw: string;
    try {
      raw = fs.readFileSync(this.filePath, "utf8");
    } catch {
      return null;
    }
    try {
      const envelope = JSON.parse(raw) as {
        encrypted?: unknown;
        data?: unknown;
      };
      if (typeof envelope.data !== "string") return null;
      const bytes = Buffer.from(envelope.data, "base64");
      const json =
        envelope.encrypted === true
          ? this.cipher.decrypt(bytes)
          : bytes.toString("utf8");
      const parsed: unknown = JSON.parse(json);
      return isStoredAuthSession(parsed) ? parsed : null;
    } catch (err) {
      console.error("[auth] stored session is unreadable:", describeError(err));
      return null;
    }
  }

  write(next: StoredAuthSession | null): void {
    try {
      if (!next) {
        fs.rmSync(this.filePath, { force: true });
        return;
      }
      const json = JSON.stringify(next);
      const encrypted = this.cipher.available();
      const data = (
        encrypted ? this.cipher.encrypt(json) : Buffer.from(json, "utf8")
      ).toString("base64");
      const contents = JSON.stringify({ version: 1, encrypted, data });
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tempPath = `${this.filePath}.${process.pid}.tmp`;
      const fd = fs.openSync(tempPath, "w", 0o600);
      try {
        fs.writeSync(fd, contents);
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      try {
        fs.renameSync(tempPath, this.filePath);
      } catch {
        fs.writeFileSync(this.filePath, contents, { mode: 0o600 });
        fs.rmSync(tempPath, { force: true });
      }
    } catch (err) {
      console.error("[auth] failed to persist session:", describeError(err));
    }
  }
}

export class AuthSessionStore extends AuthSessionCore {
  constructor(
    filePath: string,
    cipher: SessionCipher,
    deps: AuthSessionStoreDeps,
  ) {
    super(new EncryptedSessionFile(filePath, cipher), deps);
  }
}
