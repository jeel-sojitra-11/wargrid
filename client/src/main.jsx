import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/orbitron/latin-900.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "@fontsource/rajdhani/latin-500.css";
import "@fontsource/rajdhani/latin-600.css";
import "@fontsource/rajdhani/latin-700.css";
import "./styles/game.css";
import "./styles/hud.css";
import "./styles/finish.css";
import App from "./App";
import { controls } from "./stores/session";
const root = createRoot(document.getElementById("root"));
if (document.createElement("canvas").getContext("webgl2")) {
  controls();
  root.render(<App />);
} else {
  root.render(
    <div className="overlay">
      <div className="dialog">
        <h2>WebGL 2 required</h2>
        <p>
          Enable hardware acceleration or open WARGRID in a WebGL 2 browser.
        </p>
        <button onClick={() => location.reload()}>Retry</button>
      </div>
    </div>,
  );
}
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/offline.js").catch(() => {});
