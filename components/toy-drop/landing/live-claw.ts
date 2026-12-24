import type { ComponentType } from "react";

/** What the landing page gives the live claw, and what it expects back. */
export interface IdleClawProps {
  /** Pixels of the canvas above the window, where the cable runs. */
  bleedTop: number;
  /** Projects in the queue, never their names. Can change while mounted. */
  count: number;
  /** No WebGL, a lost context or any other error: the still comes back. */
  onFail: () => void;
  /** The first real frame is drawn, so the still can fade out. */
  onReady: () => void;
  /** Off screen or in a hidden tab: stop drawing, keep the scene. */
  paused: boolean;
}

/**
 * The switch for the live claw on the landing page. While this is null the
 * page shows the still and loads no 3D. To turn it on, return the import of a
 * component that fills its parent and takes IdleClawProps.
 */
export const loadLiveClaw:
  | (() => Promise<{ default: ComponentType<IdleClawProps> }>)
  | null = null;
