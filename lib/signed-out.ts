/** Shared by all tabs of this browser: when someone last signed out here. */
const KEY = "signed-out-at";

function readSignOut(): number {
  try {
    return Number(localStorage.getItem(KEY));
  } catch {
    // Storage is blocked. Other tabs notice a sign-out on their next page.
    return 0;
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
    // See above.
  }
  hidePage();
  location.replace(path);
}

/** Loads the page again after a sign-out it does not know about yet. */
export function watchSignOut(): () => void {
  // Safari only tells a tab about changes once that tab has read the storage.
  const known = readSignOut();

  function onChange(event: PageTransitionEvent | StorageEvent) {
    const isBack = "persisted" in event && event.persisted;
    const isNews = "key" in event && event.key === KEY;
    if ((isBack || isNews) && readSignOut() !== known) {
      hidePage();
      location.reload();
    }
  }

  window.addEventListener("storage", onChange);
  window.addEventListener("pageshow", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("pageshow", onChange);
  };
}
