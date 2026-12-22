import { describe, expect, it } from "vitest";
import { defaultGAConfig } from "../src/core/config";
import {
  computePopulationDiversity,
  crossoverGenes,
  evolvePopulation,
  mutateGenes,
  tournamentSelect,
} from "../src/core/genetic";
import { NeuralNetwork } from "../src/core/neural-network";
import { SeededRandom } from "../src/core/random";

describe("Genetic Algorithm Operators", () => {
  const topology = [9, 8, 4];
  const geneCount = NeuralNetwork.countGenes(topology);

  it("tournamentSelect never returns excluded parent index when pop >= 2", () => {
    const rng = new SeededRandom(123);
    const pop = Array.from({ length: 10 }, (_, i) => ({
      genes: new Array<number>(geneCount).fill(i),
      fitness: i * 100,
    }));

    for (let trial = 0; trial < 50; trial += 1) {
      const pA = tournamentSelect(pop, 4, rng);
      const pB = tournamentSelect(pop, 4, rng, pA.index);
      expect(pB.index).not.toBe(pA.index);
    }
  });

  it("BLX-alpha crossover respects weight clamp and interpolates parents", () => {
    const rng = new SeededRandom(7);
    const parentA = new Array<number>(geneCount).fill(-0.5);
    const parentB = new Array<number>(geneCount).fill(0.5);

    const child = crossoverGenes(parentA, parentB, topology, "blx-alpha", 0.25, 3.0, rng);
    expect(child).toHaveLength(geneCount);
    for (const g of child) {
      expect(g).toBeGreaterThanOrEqual(-0.75);
      expect(g).toBeLessThanOrEqual(0.75);
    }
  });

  it("node crossover preserves complete neuron weight slices from one parent", () => {
    const rng = new SeededRandom(55);
    const parentA = new Array<number>(geneCount).fill(-1);
    const parentB = new Array<number>(geneCount).fill(1);
    const child = crossoverGenes(parentA, parentB, topology, "node", 0.25, 3.0, rng);

    for (const [start, end] of NeuralNetwork.getNodeGeneSlices(topology)) {
      const firstVal = child[start];
      for (let i = start + 1; i < end; i += 1) {
        expect(child[i]).toBe(firstVal);
      }
    }
  });

  it("Gaussian mutation only perturbs a fraction of genes", () => {
    const rng = new SeededRandom(88);
    const base = new Array<number>(geneCount).fill(0.5);
    const mutated = mutateGenes(base, 0.15, 0.2, 0.0, 3.0, rng);

    const changed = mutated.filter((v, i) => v !== base[i]).length;
    expect(changed).toBeGreaterThan(0);
    expect(changed).toBeLessThan(geneCount * 0.5);
  });

  it("evolvePopulation preserves elites untouched and boosts mutation on stagnation", () => {
    const rng = new SeededRandom(100);
    const evaluated = Array.from({ length: 40 }, (_, i) => ({
      genes: new NeuralNetwork(topology, "tanh", undefined, rng).genes,
      fitness: i * 50,
    }));

    const bestOriginal = [...evaluated[evaluated.length - 1].genes];
    const ga = { ...defaultGAConfig, populationSize: 40, eliteCount: 3 };

    const normal = evolvePopulation(evaluated, topology, ga, 0, new SeededRandom(200));
    const stagnant = evolvePopulation(evaluated, topology, ga, 5, new SeededRandom(200));

    expect(normal.nextGenes).toHaveLength(40);
    expect(normal.nextGenes[0]).toEqual(bestOriginal);
    expect(stagnant.effectiveMutationRate).toBeGreaterThan(normal.effectiveMutationRate);
    expect(stagnant.effectiveSigma).toBeGreaterThan(normal.effectiveSigma);
  });

  it("computePopulationDiversity returns 0 for identical genomes and > 0 for random genomes", () => {
    const identical = Array.from({ length: 10 }, () => [0.5, -0.5, 0.2]);
    expect(computePopulationDiversity(identical, new SeededRandom(1))).toBe(0);

    const rng = new SeededRandom(2);
    const varied = Array.from({ length: 10 }, () => [rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)]);
    expect(computePopulationDiversity(varied, new SeededRandom(3))).toBeGreaterThan(0.1);
  });
});
