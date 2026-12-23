import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";  // ⬅️ umjesto BrowserRouter
import App from "./App";
import { PwaProvider } from "./pwa/PwaProvider";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <HashRouter>
      <PwaProvider><App /></PwaProvider>
    </HashRouter>
  </React.StrictMode>
);
