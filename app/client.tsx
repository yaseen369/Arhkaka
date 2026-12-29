import { createRoot } from "react-dom/client";
import "@fontsource-variable/baloo-bhaijaan-2";
import "@fontsource-variable/rubik";
import "./styles.css";
import "./themes.css";
import { App } from "./App";

createRoot(document.getElementById("app")!).render(<App />);
