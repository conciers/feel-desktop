import { installPressFeedback } from "@/shared/lib/pressFeedback";
import { startSocial } from "@/features/social/social";
import { initAutoDownload } from "@/features/downloads/autoDownload";
import { startDevices } from "@/features/connect/startDevices";
import { readNotes, startAccountSync } from "@/features/connect/accountSync";
import {
  connectOptions,
  desktopConnect,
} from "@/features/connect/desktopConnect";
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
  const devices = startDevices();
  devices.onDevices((list) => void readNotes(list).catch(() => {}));
  connectOptions.onPlayHere = devices.playsHere;
  // the device list is asked for already, see startDevices
  startAccountSync({ poll: false, roundMs: 60_000 });
  desktopConnect.start();
  startSocial();
  initAutoDownload();
}
