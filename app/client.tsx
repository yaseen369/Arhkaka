import { createRoot } from "react-dom/client";
import { ErrorBoundary } from "./ErrorBoundary";
import "@fontsource-variable/baloo-bhaijaan-2";
import "@fontsource-variable/rubik";
import "./styles.css";
import "./themes.css";
import { App } from "./App";
import { applyTheme, loadTheme } from "./theme";

applyTheme(loadTheme());

createRoot(document.getElementById("app")!).render(
  <ErrorBoundary
    fallback={(e) => (
      <main className="screen center crash">
        <p>Something went wrong. حدث خطأ.</p>
        <p className="setting-hint" dir="ltr">{e.message}</p>
        <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
          Reload · أعد التحميل
        </button>
      </main>
    )}
  >
    <App />
  </ErrorBoundary>,
);
