import React from "react";
import ReactDOM from "react-dom/client";
import App from "@/App";
import { initI18n } from "@/i18n";
import { applyContrast, applyMotion, applyTheme, initialPrefs } from "@/lib/prefs";
import { PREVIEW } from "@/lib/build";
import { watchWindowErrors } from "@/lib/diagnostics";
import "@/index.css";

// First paint in the remembered theme and language; user.db confirms them right after.
if (PREVIEW) document.documentElement.dataset.preview = "";
const initial = initialPrefs();
applyTheme(initial.theme);
applyContrast(initial.contrast);
applyMotion(initial.motion);
initI18n(initial.lang);
// Error codes only, for Copy diagnostics (Settings → About).
watchWindowErrors();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
