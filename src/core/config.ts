import type { GAConfig, SimulationConfig } from "./types";

export const defaultGAConfig: GAConfig = {
  populationSize: 160,
  eliteCount: 6,
  tournamentSize: 4,
  crossoverRate: 0.75,
  crossoverStrategy: "node",
  blxAlpha: 0.25,
  mutationRate: 0.14,
  mutationSigma: 0.25,
  resetGeneRate: 0.015,
  randomImmigrantRatio: 0.05,
  adaptiveMutation: true,
  stagnationThreshold: 3,
  weightClamp: 3.0,
  activation: "tanh",
};

export const defaultSimulationConfig: SimulationConfig = {
  worldWidth: 240,
  roadWidthRatio: 0.88,
  laneCount: 3,
  carWidth: 30,
  carHeight: 50,
  carMaxSpeed: 3.6,
  dummyMaxSpeed: 1.4,
  sensorRayCount: 7,
  sensorRayLength: 185,
  sensorRaySpread: Math.PI * 0.85,
  hiddenNeurons: 8,
  maxTicksPerGeneration: 1800,
  maxStallTicks: 160,
  scenariosPerGeneration: 1,
  baseSeed: 20260420,
  ga: { ...defaultGAConfig },
};
