import { installPressFeedback } from "@/shared/lib/pressFeedback";
import { startSocial } from "@/features/social/social";
import { initAutoDownload } from "@/features/downloads/autoDownload";
import { startAccountSync } from "@/features/connect/accountSync";
import { desktopConnect } from "@/features/connect/desktopConnect";
import { initTelemetry } from "@/shared/telemetry";
import { initBackgroundStorageAnalytics } from "@/shared/utils/cacheManager";
import { initClientVisitorSession } from "@/shared/youtube";
import { initBundleStampLog } from "@/shared/utils/bundleStampLog";

export function initMainWindowServices() {
  installPressFeedback();
  initTelemetry();
  initBackgroundStorageAnalytics();
  initClientVisitorSession();
  initBundleStampLog();
  startAccountSync({ poll: true, roundMs: 60_000 });
  desktopConnect.start();
  startSocial();
  initAutoDownload();
}
