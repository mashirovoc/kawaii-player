import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

document.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey && (e.key === "f" || e.key === "F")) e.preventDefault();
  if (e.ctrlKey && (e.key === "p" || e.key === "P")) e.preventDefault();
  if (e.ctrlKey && (e.key === "u" || e.key === "U")) e.preventDefault();
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
