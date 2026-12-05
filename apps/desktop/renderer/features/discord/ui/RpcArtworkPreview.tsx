import { useRpcArtworkStatus } from "../store/rpcArtworkStatus";
import { useTranslation } from "@/languages";
export function RpcArtworkPreview() {
  const state = useRpcArtworkStatus(),
    { t } = useTranslation();
  if (state.status === "idle") return null;
  return (
    <div className="flex items-center gap-4 rounded-xl bg-white/5 p-4">
      {state.url && (
        <img
          src={state.url}
          alt={t("settings.custom.rpc_preview")}
          className="h-16 w-16 rounded-xl object-cover"
        />
      )}
      <div className="text-xs text-text-secondary space-y-1">
        <p className="m-0 font-medium text-text-primary">
          {state.status === "converting"
            ? t("settings.custom.rpc_converting")
            : state.status === "error"
              ? state.error
              : state.animated
                ? t("settings.custom.rpc_animated")
                : t("settings.custom.rpc_static")}
        </p>
        {state.status === "ready" && state.animated && (
          <p className="m-0">{t("settings.custom.rpc_motion_hint")}</p>
        )}
      </div>
    </div>
  );
}
