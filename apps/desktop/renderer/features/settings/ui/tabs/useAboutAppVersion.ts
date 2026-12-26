import { useState, useEffect } from "react";
import { useToast } from "@/shared/ui";
import { useTranslation } from "@/languages";
import { APP_VERSION } from "@/shared/config/version";
import { useUpdaterStore } from "@/features/updater";

export function useAboutAppVersion() {
  const { t } = useTranslation();
  const { toast } = useToast();

  const [appVersion, setAppVersion] = useState(APP_VERSION);
  const [bundleInfo, setBundleInfo] = useState<{
    bundleVersion: string;
    isOta: boolean;
    sha256: string | null;
  } | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [lastCheckedTime, setLastCheckedTime] = useState<string | null>(null);

  useEffect(() => {
    if (window.feelElectron) {
      window.feelElectron
        .getAppVersion?.()
        .then((ver) => {
          if (ver) setAppVersion(ver);
        })
        .catch(() => {});

      window.feelElectron
        .bundleGetStatus?.()
        .then((status) => {
          if (status) {
            setBundleInfo({
              bundleVersion: status.bundleVersion,
              isOta: status.isOta,
              sha256: status.sha256,
            });
          }
        })
        .catch(() => {});
    }
  }, []);

  const updater = useUpdaterStore();
  /** what the button does in place of a check, once there is an update */
  const updateStep = !updater.updateInfo
    ? null
    : updater.status === "available"
      ? `Update to ${updater.updateInfo.version}`
      : updater.status === "downloading"
        ? `Downloading ${Math.round(updater.downloadProgress?.percent ?? 0)}%`
        : updater.status === "downloaded"
          ? "Restart to update"
          : null;

  const handleCheckUpdates = async () => {
    if (checkingUpdate || (updateStep && updater.status === "downloading"))
      return;
    if (updateStep) {
      await (updater.status === "downloaded"
        ? updater.installUpdate()
        : updater.startDownload());
      return;
    }
    setCheckingUpdate(true);
    try {
      await useUpdaterStore.getState().checkForUpdates();
      const status = useUpdaterStore.getState().status;
      const updateInfo = useUpdaterStore.getState().updateInfo;
      if (status === "error") {
        toast(
          useUpdaterStore.getState().error ||
            "Could not check for updates. Try again later.",
          "error",
        );
        return;
      }
      if (status === "available" && updateInfo) {
        useUpdaterStore.getState().openDialog();
      } else if (status === "idle") {
        toast(
          t("settings.about.latest_version_toast", { version: appVersion }),
          "info",
        );
      }
    } catch {
      toast("Could not check for updates. Try again later.", "error");
    } finally {
      setCheckingUpdate(false);
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      setLastCheckedTime(timeStr);
    }
  };

  return {
    appVersion,
    bundleInfo,
    checkingUpdate,
    lastCheckedTime,
    upToDate: updater.status === "idle",
    updateStep,
    handleCheckUpdates,
  };
}
