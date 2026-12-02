import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./App";
import { api } from "./lib/api";
import { setLanguage, startI18n } from "./lib/i18n";

startI18n();
api()
  .getSettings()
  .then((s) => setLanguage(s.language ?? "en"))
  .catch(() => undefined);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
