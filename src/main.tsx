import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import Widget from "./widget/WidgetApp";
import "./styles.css";

// `?widget` opens the standalone desktop widget instead of the full app; the rest of the
// query string still works, so `?widget&demo` previews it with the demo data.
const isWidget = new URLSearchParams(window.location.search).has("widget");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isWidget ? <div className="widget-stage"><Widget /></div> : <App />}
  </StrictMode>
);
