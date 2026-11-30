import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { applyEdit, getText } from "./lib/editorBridge";
import { useApp } from "./store";
import "./styles.css";
import "./styles-settings.css";

if (import.meta.env.DEV) {
  // Hooks for the end-to-end tests (e2e/run.mjs). Not included in production builds.
  (window as unknown as { __trellis: unknown }).__trellis = { getText, applyEdit, useApp };
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
