import { useSyncExternalStore } from "react";

// Keep the session provider mounted. Direct visits still use the PHP router.
const changed = "market-navigation";
const current = () => location.pathname + location.search;

export function navigate(to: string, replace = false) {
  if (replace) history.replaceState(null, "", to);
  else if (current() !== to) history.pushState(null, "", to);
  window.dispatchEvent(new Event(changed));
  window.scrollTo(0, 0);
}

function subscribe(render: () => void) {
  function follow(e: MouseEvent) {
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.shiftKey
    )
      return;
    const link =
      e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (
      !(link instanceof HTMLAnchorElement) ||
      link.target ||
      link.hasAttribute("download") ||
      link.origin !== location.origin ||
      link.hash ||
      link.hasAttribute("data-reload")
    )
      return;
    e.preventDefault();
    navigate(link.pathname + link.search);
  }
  window.addEventListener("click", follow);
  window.addEventListener("popstate", render);
  window.addEventListener(changed, render);
  return () => {
    window.removeEventListener("click", follow);
    window.removeEventListener("popstate", render);
    window.removeEventListener(changed, render);
  };
}

export function useRoute() {
  return useSyncExternalStore(subscribe, current);
}

export function submitStore(form: HTMLFormElement) {
  const params = new URLSearchParams();
  new FormData(form).forEach((value, key) => {
    if (typeof value === "string" && value) params.set(key, value);
  });
  navigate("/store" + (params.size ? "?" + params : ""));
}
