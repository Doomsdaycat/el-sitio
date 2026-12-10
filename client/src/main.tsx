import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "@fontsource/medievalsharp/latin-400.css";
// Écritures des présentations (polices libres OFL).
import "@fontsource/homemade-apple/latin-400.css";
import "@fontsource/pinyon-script/latin-400.css";
import "@fontsource/im-fell-english/latin-400.css";
import "@fontsource/unifrakturmaguntia/latin-400.css";
import "@fontsource/cinzel/latin-600.css";
import "./style.css";

createRoot(document.getElementById("racine")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
