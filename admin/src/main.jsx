import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import BlossomAdmin from "./BlossomAdmin.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BlossomAdmin />
  </StrictMode>
);
