"use client";

import {
  Component,
  type ComponentType,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import { type IdleClawProps, loadLiveClaw } from "./live-claw";

const READY_WITHIN_MS = 15_000;
const PHONE_QUERY = "(max-width: 767px)";
const CALM_QUERY = "(prefers-reduced-motion: reduce)";
/** How far the cable may rise: under the text on phones, to the top elsewhere. */
const PHONE_BLEED = 110;
const MAX_BLEED = 600;

type Phase = "still" | "loading" | "live" | "failed";

/** A crash in the 3D code must never take the page down with it. */
class ClawBoundary extends Component<
  { children: ReactNode; onFail: () => void },
  { hasFailed: boolean }
> {
  state: { hasFailed: boolean } = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  componentDidCatch() {
    this.props.onFail();
  }

  render() {
    return this.state.hasFailed ? null : this.props.children;
  }
}

function wantsStill(): boolean {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean };
  };
  return matchMedia(CALM_QUERY).matches || connection?.saveData === true;
}

function afterPageLoad(run: () => void): () => void {
  if (document.readyState === "complete") {
    const timer = setTimeout(run, 0);
    return () => clearTimeout(timer);
  }
  window.addEventListener("load", run, { once: true });
  return () => window.removeEventListener("load", run);
}

/**
 * Shows the still, and swaps in the live claw at the same size once it has
 * drawn. The page never waits for it, and every failure keeps the still.
 */
export function ClawStage({
  children,
  count,
}: {
  children: ReactNode;
  count: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("still");
  const [bleedTop, setBleedTop] = useState(0);
  const [isSeen, setIsSeen] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [Claw, setClaw] = useState<ComponentType<IdleClawProps> | null>(null);

  // Load once: after the page itself, and only when the window is on screen.
  useEffect(() => {
    const element = box.current;
    const load = loadLiveClaw;
    if (!(load && element) || wantsStill()) {
      return;
    }

    let isActive = true;
    let isStarted = false;
    const fail = () => isActive && setPhase("failed");
    let deadline: ReturnType<typeof setTimeout> | undefined;

    async function start(run: NonNullable<typeof loadLiveClaw>) {
      setPhase("loading");
      deadline = setTimeout(() => {
        if (isActive) {
          setPhase((now) => (now === "loading" ? "failed" : now));
        }
      }, READY_WITHIN_MS);
      try {
        const loaded = await run();
        if (isActive) {
          setClaw(() => loaded.default);
        }
      } catch {
        fail();
      }
    }

    const watcher = new IntersectionObserver(([entry]) => {
      setIsSeen(entry.isIntersecting);
      if (entry.isIntersecting && !isStarted) {
        isStarted = true;
        start(load);
      }
    });
    const cancel = afterPageLoad(() => watcher.observe(element));

    const measure = () => {
      const top = element.getBoundingClientRect().top + window.scrollY;
      const limit = matchMedia(PHONE_QUERY).matches ? PHONE_BLEED : MAX_BLEED;
      setBleedTop(Math.round(Math.min(top, limit)));
    };
    const sizes = new ResizeObserver(measure);
    sizes.observe(document.body);
    sizes.observe(element);

    const onVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);

    const calm = matchMedia(CALM_QUERY);
    const onCalm = () => calm.matches && fail();
    calm.addEventListener("change", onCalm);

    return () => {
      isActive = false;
      cancel();
      clearTimeout(deadline);
      watcher.disconnect();
      sizes.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      calm.removeEventListener("change", onCalm);
      // Next.js can hide this page and show it again: start over from the still.
      setClaw(null);
      setPhase("still");
    };
  }, []);

  const isLive = phase === "live";

  return (
    <div className="absolute inset-0" ref={box}>
      <div
        className={cn(
          "absolute inset-0 motion-safe:transition-opacity motion-safe:duration-300",
          isLive && "opacity-0 motion-safe:delay-300"
        )}
      >
        {children}
      </div>
      {Claw && phase !== "failed" ? (
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden rounded-b-[4.375rem] rounded-bl-[1.875rem] motion-safe:transition-opacity motion-safe:duration-500 md:rounded-b-[7.5rem] md:rounded-bl-[2.75rem]",
            isLive ? "opacity-100" : "opacity-0"
          )}
          style={{ top: -bleedTop }}
        >
          <ClawBoundary onFail={() => setPhase("failed")}>
            <Claw
              bleedTop={bleedTop}
              count={count}
              onFail={() => setPhase("failed")}
              onReady={() =>
                setPhase((now) => (now === "loading" ? "live" : now))
              }
              paused={!isSeen || isTabHidden}
            />
          </ClawBoundary>
        </div>
      ) : null}
    </div>
  );
}
