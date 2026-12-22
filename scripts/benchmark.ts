import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { defaultSimulationConfig } from "../src/core/config";
import { Simulation } from "../src/core/simulation";
import type { ActivationType, CrossoverStrategy } from "../src/core/types";

type Experiment = {
  label: string;
  activation: ActivationType;
  crossoverStrategy: CrossoverStrategy;
  adaptiveMutation: boolean;
};

const GENERATIONS = Number(process.env.BENCH_GENS ?? 35);
const SEED = Number(process.env.BENCH_SEED ?? 20260420);

const experiments: Experiment[] = [
  {
    label: "Step + Uniform (Legacy-like)",
    activation: "step",
    crossoverStrategy: "uniform",
    adaptiveMutation: false,
  },
  {
    label: "Tanh + BLX-alpha + Adaptive",
    activation: "tanh",
    crossoverStrategy: "blx-alpha",
    adaptiveMutation: true,
  },
  {
    label: "Tanh + Node Crossover + Adaptive",
    activation: "tanh",
    crossoverStrategy: "node",
    adaptiveMutation: true,
  },
];

let globalBestVal = Number.NEGATIVE_INFINITY;
let globalChampionJson: string | null = null;
let globalChampionLabel = "";

console.log(`Running ${GENERATIONS}-generation headless GA benchmark (seed=${SEED})...\n`);
console.log(
  "| Strategy | Best Val Fitness | Val Overtakes | Final Gen Avg | Final Diversity |",
);
console.log("| :--- | ---: | ---: | ---: | ---: |");

for (const exp of experiments) {
  const sim = new Simulation({
    ...defaultSimulationConfig,
    baseSeed: SEED,
    ga: {
      ...defaultSimulationConfig.ga,
      populationSize: 160,
      activation: exp.activation,
      crossoverStrategy: exp.crossoverStrategy,
      adaptiveMutation: exp.adaptiveMutation,
    },
  });

  while (sim.generation <= GENERATIONS) {
    sim.tick();
  }

  const last = sim.history[sim.history.length - 1];
  const valFit = Math.round(sim.championValidationFitness);
  const valOvertakes = sim.championValidationOvertakes;
  const avgFit = Math.round(last?.avgFitness ?? 0);
  const div = (last?.diversity ?? 0).toFixed(3);

  console.log(
    `| ${exp.label} | ${valFit} | ${valOvertakes} | ${avgFit} | ${div} |`,
  );

  if (sim.championBrain && sim.championValidationFitness > globalBestVal) {
    globalBestVal = sim.championValidationFitness;
    globalChampionLabel = exp.label;
    globalChampionJson = JSON.stringify(
      sim.championBrain.serialize({
        generation: GENERATIONS,
        validationFitness: valFit,
        validationOvertakes: valOvertakes,
        seed: SEED,
        crossoverStrategy: exp.crossoverStrategy,
      }),
      null,
      2,
    );
  }
}

if (globalChampionJson) {
  const outDir = resolve("src/assets");
  mkdirSync(outDir, { recursive: true });
  const outPath = resolve(outDir, "champion-brain.json");
  writeFileSync(outPath, `${globalChampionJson}\n`, "utf-8");
  console.log(
    `\nExported champion brain (${globalChampionLabel}, valFitness=${Math.round(globalBestVal)}) -> ${outPath}`,
  );
}
