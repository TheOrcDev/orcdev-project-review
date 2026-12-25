/** Shared by all tabs of this browser: when someone last signed out here. */
const KEY = "signed-out-at";

/** A page from the browser's memory keeps the time it was first opened. */
function isOlderThanSignOut(): boolean {
  try {
    return Number(localStorage.getItem(KEY)) > performance.timeOrigin;
  } catch {
    return false;
  }
}

/** Nothing of the old account stays in view while the next page loads. */
function hidePage() {
  document.documentElement.hidden = true;
}

/** Tells the other tabs, and goes to `path` with nothing left in memory. */
export function leaveSignedOut(path: string) {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Storage is blocked: other tabs notice it on their next page.
  }
  hidePage();
  location.replace(path);
}

export function onSignedOutElsewhere(): () => void {
  function check() {
    if (isOlderThanSignOut()) {
      hidePage();
      location.reload();
    }
  }
  function onStorage(event: StorageEvent) {
    if (event.key === KEY) {
      check();
    }
  }
  function onPageShow(event: PageTransitionEvent) {
    if (event.persisted) {
      check();
    }
  }

  window.addEventListener("storage", onStorage);
  window.addEventListener("pageshow", onPageShow);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", onPageShow);
  };
}
