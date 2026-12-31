import type { Command } from "./commands";
import {
  ACCEL,
  AUTO_STOP_DECEL,
  BRAKE_MAX,
  BRAKE_MIN,
  BRAKE_RAMP_TICKS,
  CRUISE_SNAP,
  CRUISE_STEP,
  EMERGENCY_BRAKE,
  MAX_SPEED,
  STOP_BELOW,
} from "./tuning";
import { brakeDistance, speedToStopWithin } from "./units";

const FULL_GRIP = 1000;

function coast(speed: number): number {
  if (speed < STOP_BELOW) return 0;
  const nearest =
    Math.floor((speed + CRUISE_STEP / 2) / CRUISE_STEP) * CRUISE_STEP;
  return Math.abs(speed - nearest) <= CRUISE_SNAP ? nearest : speed;
}

function brakeDecel(brakeTicks: number, grip: number): number {
  const ramp = Math.min(brakeTicks, BRAKE_RAMP_TICKS);
  return Math.floor(
    ((BRAKE_MIN * BRAKE_RAMP_TICKS + (BRAKE_MAX - BRAKE_MIN) * ramp) * grip) /
      (BRAKE_RAMP_TICKS * FULL_GRIP),
  );
}

export function controlSpeed(
  car: { speed: number; brakeTicks: number },
  held: readonly Command[],
  grip: number,
): { speed: number; brakeTicks: number } {
  const braking = held.includes("brake");
  const brakeTicks = braking ? car.brakeTicks + 1 : 0;
  if (held.includes("emergencyBrake")) {
    const decel = Math.floor((EMERGENCY_BRAKE * grip) / FULL_GRIP);
    return { speed: Math.max(0, car.speed - decel), brakeTicks };
  }
  if (braking) {
    const decel = brakeDecel(car.brakeTicks, grip);
    return { speed: Math.max(0, car.speed - decel), brakeTicks };
  }
  if (held.includes("throttle"))
    return { speed: Math.min(MAX_SPEED, car.speed + ACCEL), brakeTicks };
  return { speed: coast(car.speed), brakeTicks };
}

function autoStopDecel(grip: number): number {
  return Math.floor((AUTO_STOP_DECEL * grip) / FULL_GRIP);
}

export function stopDistance(speed: number, grip: number): number {
  return brakeDistance(speed, autoStopDecel(grip));
}

export function capBeforeObstacle(
  speed: number,
  room: number,
  grip: number,
): number {
  return Math.min(speed, speedToStopWithin(room, autoStopDecel(grip)));
}
