export type Point = {
  x: number;
  y: number;
};

export type Segment = [Point, Point];

export type Intersection = {
  x: number;
  y: number;
  offset: number;
};

export type ControlType = "AI" | "DUMMY" | "KEYS";

export type CarControls = {
  forward: boolean;
  left: boolean;
  right: boolean;
  reverse: boolean;
};

export type CrossoverStrategy = "blx-alpha" | "node" | "uniform";

export type ActivationType = "tanh" | "step";

export type GAConfig = {
  populationSize: number;
  eliteCount: number;
  tournamentSize: number;
  crossoverRate: number;
  crossoverStrategy: CrossoverStrategy;
  blxAlpha: number;
  mutationRate: number;
  mutationSigma: number;
  resetGeneRate: number;
  randomImmigrantRatio: number;
  adaptiveMutation: boolean;
  stagnationThreshold: number;
  weightClamp: number;
  activation: ActivationType;
};

export type SimulationConfig = {
  worldWidth: number;
  roadWidthRatio: number;
  laneCount: number;
  carWidth: number;
  carHeight: number;
  carMaxSpeed: number;
  dummyMaxSpeed: number;
  sensorRayCount: number;
  sensorRayLength: number;
  sensorRaySpread: number;
  hiddenNeurons: number;
  maxTicksPerGeneration: number;
  maxStallTicks: number;
  scenariosPerGeneration: number;
  baseSeed: number;
  ga: GAConfig;
};

export type CarMetrics = {
  ticks: number;
  distance: number;
  overtakes: number;
  speedSum: number;
  steeringChanges: number;
  stallTicks: number;
  tailgateTicks: number;
  reverseTicks: number;
  laneCenterTicks: number;
};

export type FitnessBreakdown = {
  distanceReward: number;
  overtakeReward: number;
  paceReward: number;
  collisionPenalty: number;
  stallAndTailgatePenalty: number;
  steeringPenalty: number;
  total: number;
};

export type GenerationStats = {
  generation: number;
  bestFitness: number;
  avgFitness: number;
  medianFitness: number;
  bestDistance: number;
  bestOvertakes: number;
  survivalRate: number;
  diversity: number;
  effectiveMutationRate: number;
  effectiveSigma: number;
  validationFitness: number;
  validationOvertakes: number;
  endReason: string;
};

export type SerializedBrain = {
  version: 2;
  topology: number[];
  activation: ActivationType;
  genes: number[];
  metadata?: {
    generation?: number;
    validationFitness?: number;
    validationOvertakes?: number;
    seed?: number;
    crossoverStrategy?: CrossoverStrategy;
  };
};
