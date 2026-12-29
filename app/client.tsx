import { createRoot } from "react-dom/client";
import "@fontsource-variable/baloo-bhaijaan-2";
import "@fontsource-variable/rubik";
import "./styles.css";
import "./themes.css";
import { App } from "./App";
import { applyTheme, loadTheme } from "./theme";

applyTheme(loadTheme());

createRoot(document.getElementById("app")!).render(<App />);
