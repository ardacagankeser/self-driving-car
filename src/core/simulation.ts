import { Car } from "./car";
import { defaultSimulationConfig } from "./config";
import { evaluateCarFitness } from "./fitness";
import { evolvePopulation, type EvaluatedGenome } from "./genetic";
import { NeuralNetwork } from "./neural-network";
import { SeededRandom } from "./random";
import { Road } from "./road";
import {
  createValidationScenario,
  generateTrafficScenario,
  type TrafficScenario,
} from "./traffic";
import type {
  FitnessBreakdown,
  GenerationStats,
  SerializedBrain,
  SimulationConfig,
} from "./types";

export type SimulationMode = "train" | "champion" | "manual";

export class Simulation {
  config: SimulationConfig;
  readonly road: Road;
  readonly topology: number[];
  readonly validationScenario: TrafficScenario;

  mode: SimulationMode = "train";
  generation = 1;
  tickInGeneration = 0;
  stagnationGenerations = 0;

  cars: Car[] = [];
  traffic: Car[] = [];
  bestCar!: Car;
  bestLiveFitness = 0;
  avgLiveFitness = 0;
  bestBreakdown: FitnessBreakdown;

  currentScenario: TrafficScenario;
  nextWaveIndex = 0;
  lastEndReason = "running";

  championBrain: NeuralNetwork | null = null;
  championValidationFitness = Number.NEGATIVE_INFINITY;
  championValidationOvertakes = 0;

  history: GenerationStats[] = [];

  private rng: SeededRandom;
  private nextEntityId = 1;

  constructor(partialConfig: Partial<SimulationConfig> = {}) {
    this.config = {
      ...defaultSimulationConfig,
      ...partialConfig,
      ga: {
        ...defaultSimulationConfig.ga,
        ...(partialConfig.ga ?? {}),
      },
    };

    // Inputs: sensor rays + normalized speed + normalized angle.
    this.topology = [
      this.config.sensorRayCount + 2,
      this.config.hiddenNeurons,
      4,
    ];

    this.road = new Road(
      this.config.worldWidth / 2,
      this.config.worldWidth * this.config.roadWidthRatio,
      this.config.laneCount,
    );

    this.rng = new SeededRandom(this.config.baseSeed);
    this.validationScenario = createValidationScenario(
      this.config.laneCount,
      this.config.dummyMaxSpeed,
    );
    this.currentScenario = this.createGenerationScenario(1);
    this.bestBreakdown = {
      distanceReward: 0,
      overtakeReward: 0,
      paceReward: 0,
      collisionPenalty: 0,
      stallAndTailgatePenalty: 0,
      steeringPenalty: 0,
      total: 0,
    };

    this.resetTraining();
  }

  resetTraining(newSeed?: number): void {
    if (newSeed !== undefined) {
      this.config.baseSeed = newSeed;
    }
    this.mode = "train";
    this.generation = 1;
    this.stagnationGenerations = 0;
    this.history = [];
    this.championBrain = null;
    this.championValidationFitness = Number.NEGATIVE_INFINITY;
    this.championValidationOvertakes = 0;
    this.rng = new SeededRandom(this.config.baseSeed);

    const initialGenes = Array.from({ length: this.config.ga.populationSize }, () => {
      const net = new NeuralNetwork(
        this.topology,
        this.config.ga.activation,
        undefined,
        this.rng,
      );
      return net.genes;
    });

    this.startGeneration(initialGenes, this.createGenerationScenario(1));
  }

  startChampionReplay(brain?: NeuralNetwork | SerializedBrain): void {
    const net =
      brain instanceof NeuralNetwork
        ? brain.clone()
        : brain
          ? NeuralNetwork.deserialize(brain)
          : this.championBrain?.clone() ?? this.bestCar.brain?.clone() ?? null;

    if (!net) return;

    this.mode = "champion";
    this.startSingleCar(net, this.validationScenario, "AI");
  }

  startManualMode(): void {
    this.mode = "manual";
    this.startSingleCar(null, this.validationScenario, "KEYS");
  }

  /**
   * Advances simulation by one deterministic fixed tick.
   */
  tick(): void {
    this.tickInGeneration += 1;
    this.spawnTrafficIfNeeded();

    for (let i = 0; i < this.traffic.length; i += 1) {
      this.traffic[i].update(this.road.borders, []);
    }

    for (let i = 0; i < this.cars.length; i += 1) {
      this.cars[i].update(
        this.road.borders,
        this.traffic,
        this.config.maxStallTicks,
      );
    }

    this.pruneTraffic();
    this.updateLiveStats();

    if (this.mode === "train" && this.shouldEndGeneration()) {
      this.finishGeneration();
    } else if (this.mode !== "train" && this.cars[0]?.damaged) {
      this.lastEndReason = this.cars[0].damageReason;
    }
  }

  tickMany(count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.tick();
    }
  }

  forceNextGeneration(): void {
    if (this.mode !== "train") return;
    this.lastEndReason = "manual";
    this.finishGeneration();
  }

  get aliveCount(): number {
    let alive = 0;
    for (let i = 0; i < this.cars.length; i += 1) {
      if (!this.cars[i].damaged) alive += 1;
    }
    return alive;
  }

  /**
   * Evaluates a single genome headlessly on the unseen holdout validation scenario.
   */
  evaluateOnValidation(brain: NeuralNetwork): {
    fitness: number;
    overtakes: number;
    distance: number;
    survived: boolean;
  } {
    const car = new Car({
      id: 1,
      x: this.road.getLaneCenter(Math.floor(this.config.laneCount / 2)),
      y: 100,
      width: this.config.carWidth,
      height: this.config.carHeight,
      controlType: "AI",
      maxSpeed: this.config.carMaxSpeed,
      sensorRayCount: this.config.sensorRayCount,
      sensorRayLength: this.config.sensorRayLength,
      sensorRaySpread: this.config.sensorRaySpread,
      brain: brain.clone(),
    });

    const traffic: Car[] = [];
    let waveIdx = 0;
    let entityId = 10;
    const waves = this.validationScenario.waves;

    for (let t = 0; t < this.config.maxTicksPerGeneration; t += 1) {
      while (waveIdx < waves.length && waves[waveIdx].y >= car.y - 950) {
        const wave = waves[waveIdx];
        for (const lane of wave.lanes) {
          traffic.push(
            new Car({
              id: entityId++,
              x: this.road.getLaneCenter(lane),
              y: wave.y,
              width: this.config.carWidth,
              height: this.config.carHeight,
              controlType: "DUMMY",
              maxSpeed: wave.speed,
            }),
          );
        }
        waveIdx += 1;
      }

      for (let i = 0; i < traffic.length; i += 1) {
        traffic[i].update(this.road.borders, []);
      }

      car.update(this.road.borders, traffic, this.config.maxStallTicks);

      // Prune passed traffic far behind.
      for (let i = traffic.length - 1; i >= 0; i -= 1) {
        if (traffic[i].y > car.y + 400) {
          traffic.splice(i, 1);
        }
      }

      if (car.damaged) break;
    }

    const breakdown = evaluateCarFitness(car);
    return {
      fitness: breakdown.total,
      overtakes: car.metrics.overtakes,
      distance: car.metrics.distance,
      survived: !car.damaged,
    };
  }

  private startGeneration(geneList: number[][], scenario: TrafficScenario): void {
    this.currentScenario = scenario;
    this.traffic = [];
    this.nextWaveIndex = 0;
    this.tickInGeneration = 0;
    this.lastEndReason = "running";
    this.nextEntityId = 1;

    const startLane = Math.floor(this.config.laneCount / 2);
    const startX = this.road.getLaneCenter(startLane);

    this.cars = geneList.map((genes) => {
      const brain = new NeuralNetwork(
        this.topology,
        this.config.ga.activation,
        genes,
      );
      return new Car({
        id: this.nextEntityId++,
        x: startX,
        y: 100,
        width: this.config.carWidth,
        height: this.config.carHeight,
        controlType: "AI",
        maxSpeed: this.config.carMaxSpeed,
        sensorRayCount: this.config.sensorRayCount,
        sensorRayLength: this.config.sensorRayLength,
        sensorRaySpread: this.config.sensorRaySpread,
        brain,
      });
    });

    this.bestCar = this.cars[0];
    this.updateLiveStats();
  }

  private startSingleCar(
    brain: NeuralNetwork | null,
    scenario: TrafficScenario,
    controlType: "AI" | "KEYS",
  ): void {
    this.currentScenario = scenario;
    this.traffic = [];
    this.nextWaveIndex = 0;
    this.tickInGeneration = 0;
    this.lastEndReason = "running";
    this.nextEntityId = 1;

    const startLane = Math.floor(this.config.laneCount / 2);
    const car = new Car({
      id: this.nextEntityId++,
      x: this.road.getLaneCenter(startLane),
      y: 100,
      width: this.config.carWidth,
      height: this.config.carHeight,
      controlType,
      maxSpeed: this.config.carMaxSpeed,
      sensorRayCount: this.config.sensorRayCount,
      sensorRayLength: this.config.sensorRayLength,
      sensorRaySpread: this.config.sensorRaySpread,
      brain: brain ?? undefined,
    });

    this.cars = [car];
    this.bestCar = car;
    this.updateLiveStats();
  }

  private updateLiveStats(): void {
    let totalFitness = 0;
    let bestOverall: Car = this.cars[0];
    let bestOverallScore = -1;
    let bestAlive: Car | null = null;
    let bestAliveScore = -1;

    for (let i = 0; i < this.cars.length; i += 1) {
      const car = this.cars[i];
      const score = evaluateCarFitness(car).total;
      totalFitness += score;

      if (score > bestOverallScore) {
        bestOverallScore = score;
        bestOverall = car;
      }
      if (!car.damaged && score > bestAliveScore) {
        bestAliveScore = score;
        bestAlive = car;
      }
    }

    this.bestCar = bestAlive ?? bestOverall;
    this.bestBreakdown = evaluateCarFitness(this.bestCar);
    this.bestLiveFitness = bestOverallScore;
    this.avgLiveFitness = this.cars.length > 0 ? totalFitness / this.cars.length : 0;
  }

  private shouldEndGeneration(): boolean {
    if (this.tickInGeneration >= this.config.maxTicksPerGeneration) {
      this.lastEndReason = "max ticks";
      return true;
    }
    if (this.aliveCount === 0) {
      this.lastEndReason = "all crashed";
      return true;
    }
    return false;
  }

  private finishGeneration(): void {
    const evaluated: EvaluatedGenome[] = [];
    let bestCar = this.cars[0];
    let bestScore = -1;
    let sumFitness = 0;
    let survived = 0;

    for (let i = 0; i < this.cars.length; i += 1) {
      const car = this.cars[i];
      const score = evaluateCarFitness(car).total;
      sumFitness += score;
      if (!car.damaged) survived += 1;

      if (score > bestScore) {
        bestScore = score;
        bestCar = car;
      }

      if (car.brain) {
        evaluated.push({ genes: car.brain.genes, fitness: score });
      }
    }

    const sortedScores = evaluated.map((e) => e.fitness).sort((a, b) => a - b);
    const medianFitness =
      sortedScores.length > 0
        ? sortedScores[Math.floor(sortedScores.length / 2)]
        : 0;

    // Evaluate generation leader on unseen holdout benchmark for fair champion selection.
    let valFitness = 0;
    let valOvertakes = 0;
    if (bestCar.brain) {
      const val = this.evaluateOnValidation(bestCar.brain);
      valFitness = val.fitness;
      valOvertakes = val.overtakes;

      if (val.fitness > this.championValidationFitness + 10) {
        this.championValidationFitness = val.fitness;
        this.championValidationOvertakes = val.overtakes;
        this.championBrain = bestCar.brain.clone();
        this.stagnationGenerations = 0;
      } else {
        this.stagnationGenerations += 1;
      }
    }

    const evolution = evolvePopulation(
      evaluated,
      this.topology,
      this.config.ga,
      this.stagnationGenerations,
      this.rng,
    );

    const stats: GenerationStats = {
      generation: this.generation,
      bestFitness: bestScore,
      avgFitness: evaluated.length > 0 ? sumFitness / evaluated.length : 0,
      medianFitness,
      bestDistance: bestCar.metrics.distance,
      bestOvertakes: bestCar.metrics.overtakes,
      survivalRate: this.cars.length > 0 ? survived / this.cars.length : 0,
      diversity: evolution.diversity,
      effectiveMutationRate: evolution.effectiveMutationRate,
      effectiveSigma: evolution.effectiveSigma,
      validationFitness: valFitness,
      validationOvertakes: valOvertakes,
      endReason: this.lastEndReason,
    };

    this.history = [...this.history, stats].slice(-120);
    this.generation += 1;

    // Fresh seeded scenario every generation to prevent memorizing a single track.
    const nextScenario = this.createGenerationScenario(this.generation);
    this.startGeneration(evolution.nextGenes, nextScenario);
  }

  private createGenerationScenario(gen: number): TrafficScenario {
    return generateTrafficScenario({
      id: `gen-${gen}`,
      name: `Gen #${gen} Traffic`,
      seed: this.config.baseSeed + gen * 7919,
      laneCount: this.config.laneCount,
      waveCount: 45,
      startY: -220,
      baseGap: 300,
      gapJitter: 95,
      doubleCarProbability: 0.35,
      dummyMaxSpeed: this.config.dummyMaxSpeed,
    });
  }

  private spawnTrafficIfNeeded(): void {
    const waves = this.currentScenario.waves;
    const lookaheadY = this.bestCar.y - 950;

    while (this.nextWaveIndex < waves.length && waves[this.nextWaveIndex].y >= lookaheadY) {
      const wave = waves[this.nextWaveIndex];
      for (const lane of wave.lanes) {
        this.traffic.push(
          new Car({
            id: this.nextEntityId++,
            x: this.road.getLaneCenter(lane),
            y: wave.y,
            width: this.config.carWidth,
            height: this.config.carHeight,
            controlType: "DUMMY",
            maxSpeed: wave.speed,
          }),
        );
      }
      this.nextWaveIndex += 1;
    }
  }

  private pruneTraffic(): void {
    const pruneY = this.bestCar.y + 500;
    for (let i = this.traffic.length - 1; i >= 0; i -= 1) {
      if (this.traffic[i].y > pruneY) {
        this.traffic.splice(i, 1);
      }
    }
  }
}
