import { describe, expect, it } from "vitest";
import { Car } from "../src/core/car";
import { defaultSimulationConfig } from "../src/core/config";
import { evaluateCarFitness } from "../src/core/fitness";
import { Simulation } from "../src/core/simulation";

describe("Simulation & Fitness", () => {
  it("runs deterministically for identical seeds", () => {
    const cfg = {
      ...defaultSimulationConfig,
      maxTicksPerGeneration: 120,
      ga: { ...defaultSimulationConfig.ga, populationSize: 24, eliteCount: 2 },
    };

    const simA = new Simulation(cfg);
    const simB = new Simulation(cfg);

    simA.tickMany(250);
    simB.tickMany(250);

    expect(simA.generation).toBe(simB.generation);
    expect(simA.history.length).toBe(simB.history.length);
    expect(simA.history[0].bestFitness).toBeCloseTo(simB.history[0].bestFitness, 6);
    expect(simA.history[0].validationFitness).toBeCloseTo(
      simB.history[0].validationFitness,
      6,
    );
  });

  it("rewards clean overtaking higher than crashing", () => {
    const cleanCar = new Car({
      id: 1,
      x: 100,
      y: -500,
      width: 30,
      height: 50,
      controlType: "AI",
      maxSpeed: 3.6,
    });
    cleanCar.metrics.ticks = 200;
    cleanCar.metrics.distance = 600;
    cleanCar.metrics.overtakes = 3;
    cleanCar.metrics.speedSum = 600;

    const crashedCar = new Car({
      id: 2,
      x: 100,
      y: -500,
      width: 30,
      height: 50,
      controlType: "AI",
      maxSpeed: 3.6,
    });
    crashedCar.metrics.ticks = 200;
    crashedCar.metrics.distance = 600;
    crashedCar.metrics.overtakes = 3;
    crashedCar.metrics.speedSum = 600;
    crashedCar.damaged = true;
    crashedCar.damageReason = "traffic";

    const cleanScore = evaluateCarFitness(cleanCar).total;
    const crashedScore = evaluateCarFitness(crashedCar).total;
    expect(cleanScore).toBeGreaterThan(crashedScore);
  });

  it("advances generations automatically and tracks validation champion", () => {
    const sim = new Simulation({
      ...defaultSimulationConfig,
      maxTicksPerGeneration: 150,
      ga: { ...defaultSimulationConfig.ga, populationSize: 30, eliteCount: 2 },
    });

    while (sim.generation < 4) {
      sim.tick();
    }

    expect(sim.history).toHaveLength(3);
    expect(sim.championBrain).not.toBeNull();
    expect(sim.championValidationFitness).toBeGreaterThanOrEqual(0);
  });
});
