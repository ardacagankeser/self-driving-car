import { clamp } from "./geometry";
import { NeuralNetwork } from "./neural-network";
import type { SeededRandom } from "./random";
import type { CrossoverStrategy, GAConfig } from "./types";

export type EvaluatedGenome = {
  genes: number[];
  fitness: number;
};

export type EvolutionResult = {
  nextGenes: number[][];
  diversity: number;
  effectiveMutationRate: number;
  effectiveSigma: number;
};

/**
 * Tournament selection with guaranteed distinct second parent when population >= 2.
 */
export function tournamentSelect(
  ranked: EvaluatedGenome[],
  tournamentSize: number,
  rng: SeededRandom,
  excludeIndex = -1,
): { index: number; genome: EvaluatedGenome } {
  const n = ranked.length;
  const k = Math.max(2, Math.min(tournamentSize, n));

  let bestIdx = -1;
  for (let i = 0; i < k; i += 1) {
    let idx = rng.int(0, n - 1);
    if (idx === excludeIndex && n > 1) {
      idx = (idx + 1 + rng.int(0, n - 2)) % n;
    }
    if (bestIdx === -1 || ranked[idx].fitness > ranked[bestIdx].fitness) {
      bestIdx = idx;
    }
  }

  return { index: bestIdx, genome: ranked[bestIdx] };
}

/**
 * Crossover operators tailored for continuous neuroevolution genomes.
 */
export function crossoverGenes(
  parentA: number[],
  parentB: number[],
  topology: number[],
  strategy: CrossoverStrategy,
  blxAlpha: number,
  weightClamp: number,
  rng: SeededRandom,
): number[] {
  const len = parentA.length;
  const child = new Array<number>(len);

  if (strategy === "blx-alpha") {
    for (let i = 0; i < len; i += 1) {
      const a = parentA[i];
      const b = parentB[i];
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const span = hi - lo;
      const value = rng.range(lo - blxAlpha * span, hi + blxAlpha * span);
      child[i] = clamp(value, -weightClamp, weightClamp);
    }
    return child;
  }

  if (strategy === "node") {
    const slices = NeuralNetwork.getNodeGeneSlices(topology);
    for (let s = 0; s < slices.length; s += 1) {
      const [start, end] = slices[s];
      const source = rng.next() < 0.5 ? parentA : parentB;
      for (let i = start; i < end; i += 1) {
        child[i] = source[i];
      }
    }
    return child;
  }

  // Uniform crossover fallback.
  for (let i = 0; i < len; i += 1) {
    child[i] = rng.next() < 0.5 ? parentA[i] : parentB[i];
  }
  return child;
}

/**
 * Proper per-gene Gaussian perturbation + low-probability gene reset.
 * Preserves good traits while enabling smooth local refinement.
 */
export function mutateGenes(
  genes: number[],
  mutationRate: number,
  sigma: number,
  resetGeneRate: number,
  weightClamp: number,
  rng: SeededRandom,
): number[] {
  const mutated = [...genes];
  for (let i = 0; i < mutated.length; i += 1) {
    const roll = rng.next();
    if (roll < resetGeneRate) {
      mutated[i] = rng.range(-1, 1);
    } else if (roll < resetGeneRate + mutationRate) {
      mutated[i] = clamp(
        mutated[i] + rng.gaussian(0, sigma),
        -weightClamp,
        weightClamp,
      );
    }
  }
  return mutated;
}

/**
 * Estimates genetic diversity via mean pairwise RMS Euclidean distance
 * across a deterministic sample of individuals.
 */
export function computePopulationDiversity(
  population: number[][],
  rng: SeededRandom,
  sampleSize = 24,
): number {
  const n = population.length;
  if (n < 2) return 0;

  const k = Math.min(sampleSize, n);
  const sampled: number[][] = [];
  for (let i = 0; i < k; i += 1) {
    sampled.push(population[rng.int(0, n - 1)]);
  }

  let pairCount = 0;
  let distSum = 0;
  const geneLen = sampled[0].length;

  for (let i = 0; i < k; i += 1) {
    for (let j = i + 1; j < k; j += 1) {
      let sq = 0;
      const a = sampled[i];
      const b = sampled[j];
      for (let g = 0; g < geneLen; g += 1) {
        const d = a[g] - b[g];
        sq += d * d;
      }
      distSum += Math.sqrt(sq / geneLen);
      pairCount += 1;
    }
  }

  return pairCount > 0 ? distSum / pairCount : 0;
}

/**
 * Produces the next generation using elitism, tournament selection,
 * configurable crossover, adaptive Gaussian mutation, and random immigrants.
 */
export function evolvePopulation(
  evaluated: EvaluatedGenome[],
  topology: number[],
  ga: GAConfig,
  stagnationGenerations: number,
  rng: SeededRandom,
): EvolutionResult {
  const ranked = [...evaluated].sort((a, b) => b.fitness - a.fitness);
  const diversity = computePopulationDiversity(
    ranked.map((e) => e.genes),
    rng,
  );

  // Adaptive mutation: boost exploration when stuck or diversity collapses.
  let effectiveMutationRate = ga.mutationRate;
  let effectiveSigma = ga.mutationSigma;

  if (ga.adaptiveMutation) {
    const stagnating = stagnationGenerations >= ga.stagnationThreshold;
    const lowDiversity = diversity < 0.22;
    if (stagnating || lowDiversity) {
      const boostSteps = Math.min(
        4,
        Math.max(1, stagnationGenerations - ga.stagnationThreshold + 1),
      );
      effectiveMutationRate = clamp(
        ga.mutationRate * (1 + 0.35 * boostSteps),
        ga.mutationRate,
        0.55,
      );
      effectiveSigma = clamp(
        ga.mutationSigma * (1 + 0.25 * boostSteps),
        ga.mutationSigma,
        0.75,
      );
    }
  }

  const nextGenes: number[][] = [];
  const eliteCount = Math.max(1, Math.min(ga.eliteCount, ga.populationSize));
  const immigrantCount = Math.floor(ga.populationSize * ga.randomImmigrantRatio);

  // 1. Elitism: carry top performers untouched.
  for (let i = 0; i < eliteCount; i += 1) {
    nextGenes.push([...ranked[i].genes]);
  }

  // 2. Local fine-tuning: small-sigma copies of the top 2 elites.
  const fineTuneCount = Math.min(4, Math.max(0, ga.populationSize - nextGenes.length - immigrantCount));
  for (let i = 0; i < fineTuneCount; i += 1) {
    const elite = ranked[i % Math.min(2, ranked.length)];
    nextGenes.push(
      mutateGenes(
        elite.genes,
        ga.mutationRate * 0.6,
        ga.mutationSigma * 0.4,
        0,
        ga.weightClamp,
        rng,
      ),
    );
  }

  // 3. Selection + Crossover + Mutation.
  const targetBeforeImmigrants = ga.populationSize - immigrantCount;
  while (nextGenes.length < targetBeforeImmigrants) {
    const pA = tournamentSelect(ranked, ga.tournamentSize, rng);
    let child: number[];

    if (rng.next() < ga.crossoverRate && ranked.length >= 2) {
      const pB = tournamentSelect(ranked, ga.tournamentSize, rng, pA.index);
      child = crossoverGenes(
        pA.genome.genes,
        pB.genome.genes,
        topology,
        ga.crossoverStrategy,
        ga.blxAlpha,
        ga.weightClamp,
        rng,
      );
    } else {
      child = [...pA.genome.genes];
    }

    child = mutateGenes(
      child,
      effectiveMutationRate,
      effectiveSigma,
      ga.resetGeneRate,
      ga.weightClamp,
      rng,
    );
    nextGenes.push(child);
  }

  // 4. Random immigrants for sustained genetic diversity.
  while (nextGenes.length < ga.populationSize) {
    const fresh = new NeuralNetwork(topology, ga.activation, undefined, rng);
    nextGenes.push(fresh.genes);
  }

  return {
    nextGenes,
    diversity,
    effectiveMutationRate,
    effectiveSigma,
  };
}
