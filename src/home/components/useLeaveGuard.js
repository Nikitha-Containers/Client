import { useEffect } from "react";

const question = "Leave without saving? The details you entered will be lost.";
let unsaved = false;
export const canLeave = () => {
  if (unsaved && !window.confirm(question)) return false;
  unsaved = false;
  return true;
};

// Ask before links, the Back button or closing the tab discard a form.
export default function useLeaveGuard(dirty) {
  useEffect(() => {
    unsaved = dirty;
    if (!dirty) return;
    // An extra history entry for this page catches the Back button.
    const { state } = window.history;
    window.history.pushState(state, "", window.location.href);
    const close = (e) => e.preventDefault();
    const click = (e) => {
      const link = e.target.closest?.("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download"))
        return;
      if (!canLeave()) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const back = () => {
      if (!unsaved) return;
      if (canLeave()) window.history.back();
      else window.history.pushState(state, "", window.location.href);
    };
    window.addEventListener("beforeunload", close);
    window.addEventListener("popstate", back);
    document.addEventListener("click", click, true);
    return () => {
      unsaved = false;
      window.removeEventListener("beforeunload", close);
      window.removeEventListener("popstate", back);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
}
