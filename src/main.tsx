import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@webai-demos/ui/fonts";
import "@webai-demos/ui/tokens.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
