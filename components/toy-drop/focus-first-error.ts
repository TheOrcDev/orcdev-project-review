/**
 * Goes to the first wrong field. Focus alone can leave it above the screen on a
 * phone, so its label and message are brought into view with it.
 * `*:scroll-my-6` on the form leaves some room around them.
 */
export function focusFirstError(form: HTMLFormElement | null) {
  const field = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
  field?.focus({ preventScroll: true });
  field?.parentElement?.scrollIntoView({ block: "nearest" });
}
