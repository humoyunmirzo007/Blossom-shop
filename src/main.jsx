import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import BlossomShop from "./BlossomShop.jsx";
import BlossomAdmin from "./BlossomAdmin.jsx";

/* Minimal path switch — avoids pulling in a router for two pages.
   /        → storefront
   /admin   → admin dashboard
   vercel.json rewrites every path to index.html so deep links survive a refresh. */
function Router() {
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  return path.replace(/\/+$/, "") === "/admin" ? <BlossomAdmin /> : <BlossomShop />;
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Router />
  </StrictMode>
);
