import { SeededRandom } from "./random";

export type TrafficWave = {
  id: number;
  y: number;
  lanes: number[];
  speed: number;
};

export type TrafficScenario = {
  id: string;
  name: string;
  seed: number;
  waves: TrafficWave[];
};

export function generateTrafficScenario(options: {
  id: string;
  name: string;
  seed: number;
  laneCount: number;
  waveCount: number;
  startY?: number;
  baseGap?: number;
  gapJitter?: number;
  doubleCarProbability?: number;
  dummyMaxSpeed?: number;
}): TrafficScenario {
  const rng = new SeededRandom(options.seed);
  const startY = options.startY ?? -220;
  const baseGap = options.baseGap ?? 310;
  const gapJitter = options.gapJitter ?? 90;
  const doubleProb = options.doubleCarProbability ?? 0.35;
  const dummyMaxSpeed = options.dummyMaxSpeed ?? 1.4;

  const waves: TrafficWave[] = [];
  let currentY = startY;
  let lastSingleOpenLane = -1;

  for (let i = 0; i < options.waveCount; i += 1) {
    const lanes = Array.from({ length: options.laneCount }, (_, idx) => idx);
    const shuffled = rng.shuffle(lanes);

    // First wave is always a single car to give a clean launch; afterwards 1 or 2 cars (never blocking all lanes).
    const maxCars = Math.max(1, options.laneCount - 1);
    const carCount =
      i === 0 ? 1 : rng.next() < doubleProb ? Math.min(2, maxCars) : 1;

    let chosen = shuffled.slice(0, carCount).sort((a, b) => a - b);

    // Ensure if we have a single open lane, we don't jump impossibly far across consecutive tight waves.
    if (options.laneCount === 3 && chosen.length === 2) {
      const openLane = [0, 1, 2].find((l) => !chosen.includes(l)) ?? 1;
      if (lastSingleOpenLane !== -1 && Math.abs(openLane - lastSingleOpenLane) === 2) {
        // Shift open lane to center for physical passability.
        chosen = [0, 2];
        lastSingleOpenLane = 1;
      } else {
        lastSingleOpenLane = openLane;
      }
    } else {
      lastSingleOpenLane = -1;
    }

    waves.push({
      id: i + 1,
      y: currentY,
      lanes: chosen,
      speed: dummyMaxSpeed,
    });

    currentY -= baseGap + rng.next() * gapJitter;
  }

  return {
    id: options.id,
    name: options.name,
    seed: options.seed,
    waves,
  };
}

/**
 * Fixed unseen benchmark scenario used solely to validate generalization
 * and fairly compare champions across generations.
 */
export function createValidationScenario(
  laneCount = 3,
  dummyMaxSpeed = 1.4,
): TrafficScenario {
  return generateTrafficScenario({
    id: "holdout-validation",
    name: "Unseen Validation Parkour",
    seed: 987654321,
    laneCount,
    waveCount: 40,
    startY: -220,
    baseGap: 300,
    gapJitter: 80,
    doubleCarProbability: 0.4,
    dummyMaxSpeed,
  });
}
