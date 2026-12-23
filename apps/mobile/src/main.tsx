import React from "react";
import ReactDOM from "react-dom/client";
import { initGlobalErrorHandlers } from "@/shared/utils/globalErrorHandlers";
import { hydrateScreenCache } from "@/shared/cache/screenCache";
import { applyStoredTheme } from "@/shared/utils/storedTheme";
import { installBridge } from "./native/bridge";
import { installInsets, installSystemBars } from "./native/insets";
import { installBackButton } from "./app/backStack";
import { installLongPress } from "./app/longPress";
import { revealApp } from "./app/boot";
import "./styles/fonts.css";
import "./styles/phone.css";

// stores read the account and the platform while their modules load, so the
// bridge has to exist before anything from the renderer is imported
installBridge();
installInsets();
installBackButton();
installLongPress();
initGlobalErrorHandlers();
applyStoredTheme();
installSystemBars();

async function loadRoot(): Promise<React.ReactElement> {
  const [
    { initMainWindowServices },
    { default: App },
    { default: RootErrorBoundary },
  ] = await Promise.all([
    import("@/app/mainWindowServices"),
    import("@/app/App"),
    import("@/shared/ui/RootErrorBoundary"),
    hydrateScreenCache(),
  ]);
  initMainWindowServices();
  return (
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  );
}

// a crash before the first screen must not leave the boot mark up forever
const giveUp = setTimeout(revealApp, 8000);

void loadRoot()
  .then((root) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>{root}</React.StrictMode>,
    );
  })
  .catch((error) => {
    clearTimeout(giveUp);
    revealApp();
    throw error;
  });
