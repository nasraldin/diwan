import { useEffect, useState } from "react";

export type Route = { page: "home" } | { page: "usage" } | { page: "run"; runId: string };

const RUN = /^#\/runs\/([0-9a-f-]{36})$/;

export function parseRoute(hash: string): Route {
  if (hash === "#/usage") return { page: "usage" };
  const run = RUN.exec(hash);
  return run?.[1] === undefined ? { page: "home" } : { page: "run", runId: run[1] };
}

export function navigate(route: Route): void {
  if (route.page === "home") {
    window.location.hash = "#/";
    return;
  }
  if (route.page === "usage") {
    window.location.hash = "#/usage";
    return;
  }
  window.location.hash = `#/runs/${route.runId}`;
}

/** The page's route lives in the hash, so the page URL (and the bridge's trust) never changes. */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseRoute(window.location.hash));
    };
    window.addEventListener("hashchange", onChange);
    return () => {
      window.removeEventListener("hashchange", onChange);
    };
  }, []);
  return route;
}
