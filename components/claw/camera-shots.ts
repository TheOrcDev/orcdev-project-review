/** Where the camera wants to be in each beat. */
import type { Vector3 } from "three";
import type { Beat } from "./show";

export interface Shot {
  at: readonly [x: number, y: number, z: number];
  /** This much has to stay in view. */
  height: number;
  /** Downward angle. */
  pitch: number;
  speed: number;
  width: number;
  /** Sideways angle. */
  yaw: number;
}

export interface Scenery {
  aspect: number;
  claw: Vector3;
  exit: Vector3;
  isLite: boolean;
  isPit: boolean;
  isRevealed: boolean;
  /** Size of one toy. */
  radius: number;
  target: Vector3;
  /** Sideways angle while nothing happens. */
  yaw: number;
}

const FRONT: Shot = {
  at: [0, 1.5, 0.6],
  height: 7.2,
  pitch: 0.08,
  speed: 3.5,
  width: 7.2,
  yaw: 0,
};

/** The whole machine, with room for the controls on a narrow screen. */
function wholeMachine({ aspect, isLite, isPit, yaw }: Scenery): Shot {
  const shared = { pitch: 0.1, speed: 3, yaw };
  if (isPit) {
    const width = isLite ? 5.9 : 7.7;
    return { ...shared, at: [0, 0.88, 0.6], height: 8.9, width };
  }
  return aspect < 1
    ? { ...shared, at: [0, 1.95, 0.6], height: 11.2, width: 7.7 }
    : { ...shared, at: [0, 1.5, 0.6], height: 10.1, width: 7.7 };
}

export function shotFor(beat: Beat | null, scenery: Scenery): Shot {
  const { claw, exit, isLite, isPit, isRevealed, radius, target } = scenery;
  if (isRevealed) {
    return FRONT;
  }
  switch (beat) {
    case "wake":
    case "travel":
      return {
        at: [0, isPit ? 1.9 : 2.35, 0],
        height: 6,
        pitch: 0.12,
        speed: 2.6,
        width: isPit && isLite ? 5.4 : 7.2,
        yaw: -0.06,
      };
    case "settle":
      return {
        at: [target.x * 0.6, 2.2, target.z],
        height: 4.7,
        pitch: 0.14,
        speed: 3.2,
        width: 5.4,
        yaw: -0.05,
      };
    case "drop":
    case "grab": {
      const height = Math.max(3.1, radius * 8);
      return {
        at: [target.x * 0.85, target.y + height * 0.2, target.z],
        height,
        pitch: 0.2,
        speed: beat === "drop" ? 2.6 : 4,
        width: height * 1.05,
        yaw: 0.03,
      };
    }
    case "lift": {
      const height = Math.max(2.9, radius * 6.6);
      return {
        at: [target.x * 0.9, claw.y + height * 0.08, target.z],
        height,
        pitch: 0.08,
        speed: 5,
        width: height * 1.05,
        yaw: 0.08,
      };
    }
    case "carry":
      return {
        at: [claw.x * 0.75, 2.7, 0.4],
        height: 4.6,
        pitch: 0.1,
        speed: 3.4,
        width: 5.2,
        yaw: 0.04,
      };
    case "release":
      return {
        at: [exit.x * 0.82, isPit ? 1.3 : 0.7, 1.5],
        height: 5.6,
        pitch: 0.12,
        speed: 5,
        width: 4.6,
        yaw: 0.1,
      };
    case "arrive":
    case "open":
      return FRONT;
    default:
      return wholeMachine(scenery);
  }
}
