import type { Car } from "./car";
import type { FitnessBreakdown } from "./types";

/**
 * Clean, transparent 6-component fitness function.
 * Designed to reward smooth, fast, collision-free overtaking
 * without opaque 20-term reward hacking.
 */
export function evaluateCarFitness(car: Car): FitnessBreakdown {
  const m = car.metrics;
  const avgSpeed = m.ticks > 0 ? m.speedSum / m.ticks : 0;

  const distanceReward = m.distance * 1.0;
  const overtakeReward = m.overtakes * 420;
  const paceReward = avgSpeed * 120;

  const collisionPenalty =
    car.damaged && car.damageReason !== "stall" ? 350 : 0;

  const stallAndTailgatePenalty =
    m.stallTicks * 1.2 + m.tailgateTicks * 1.8 + m.reverseTicks * 2.5;

  const steeringPenalty = m.steeringChanges * 6.0;

  const rawTotal =
    distanceReward +
    overtakeReward +
    paceReward -
    collisionPenalty -
    stallAndTailgatePenalty -
    steeringPenalty;

  return {
    distanceReward,
    overtakeReward,
    paceReward,
    collisionPenalty,
    stallAndTailgatePenalty,
    steeringPenalty,
    total: Math.max(0, rawTotal),
  };
}
