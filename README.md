# Self-Driving Car — Neuroevolution Lab

[![CI & Deploy](https://github.com/ardacagankeser/self-driving-car/actions/workflows/ci.yml/badge.svg)](https://github.com/ardacagankeser/self-driving-car/actions/workflows/ci.yml)
![Zero Runtime Dependencies](https://img.shields.io/badge/runtime%20deps-0-22d3ee)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6)
![License: MIT](https://img.shields.io/badge/License-MIT-34d399)

An interactive **from-scratch 2D autonomous driving neuroevolution lab** built in pure TypeScript and HTML5 Canvas — **zero machine learning, physics, or UI runtime libraries** (~14 kB gzipped).

**Live Demo:** [ardacagankeser.github.io/self-driving-car](https://ardacagankeser.github.io/self-driving-car/)

> The original Vanilla JS prototype is preserved at the [`legacy/vanilla-js`](https://github.com/ardacagankeser/self-driving-car/tree/legacy/vanilla-js) tag.

---

## Key Features

- **Instant Pre-Trained Champion Mode:** Click **▶ Watch Trained Champion** to immediately watch an evolved neural network overtake 21+ vehicles on an unseen validation highway without waiting for training.
- **Proper Genetic Algorithm Engine:**
  - Flat gene-vector neural network (`[9, 8, 4]`: 7 ray-casting sensors + normalized speed + steering angle → `tanh` hidden layer → 4 discrete controls).
  - **Elitism** + **Local Fine-Tuning** + **Tournament Selection** (distinct parents guaranteed).
  - Configurable crossover strategies: **Node-level (Neuron) Crossover**, **BLX-α Blend Crossover**, and **Uniform Crossover**.
  - **Per-gene Gaussian Mutation** (`N(0, σ)`) with low-probability gene resets and **Adaptive Mutation** triggered on stagnation or diversity collapse.
  - **Generalization via Unseen Holdout Validation:** Training traffic changes every generation (deterministic Mulberry32 PRNG) so networks learn general driving rather than memorizing a single track, while champions are ranked strictly on a fixed unseen validation parkour.
- **Interactive Lab & Telemetry:**
  - Playback speed from `1x` to `50x`, single-tick stepping, pause/resume, and **Manual Drive** (`WASD` / Arrow keys).
  - Live neural network visualizer, 6-component **Fitness Breakdown**, and **Best / Validation / Avg / Diversity** trend chart.
  - Save/load brains in `localStorage` or export/import portable JSON files.

---

## Empirical GA Benchmark (35 Generations, Unseen Validation Track)

Run `npm run bench` to reproduce this headless comparison (`seed=20260420`, population `160`):

| Strategy | Best Validation Fitness | Validation Overtakes | Final Gen Avg | Final Diversity |
| :--- | ---: | ---: | ---: | ---: |
| Step + Uniform (Legacy-like) | 5,326 | 7 | 1,508 | 0.582 |
| Tanh + BLX-α + Adaptive | 8,293 | 12 | 626 | 0.868 |
| **Tanh + Node Crossover + Adaptive** | **13,833** | **21** | **1,354** | **1.106** |

**Why Node Crossover wins:** In feedforward neuroevolution, independently swapping individual weights across two parents often breaks hidden-neuron feature detectors (the *competing conventions* problem). Swapping complete neuron slices (all incoming weights + bias together) preserves learned steering/avoidance features and achieves **2.6× higher validation fitness** and **3× more overtakes** than the legacy baseline.

---

## Architecture

The simulation core (`src/core/`) has **zero DOM dependencies**, allowing identical deterministic execution in the browser, unit tests, and Node.js headless benchmarks:

```text
src/
├── core/
│   ├── random.ts          # Mulberry32 PRNG + Box-Muller Gaussian sampler
│   ├── geometry.ts        # Segment & polygon intersection helpers
│   ├── road.ts            # Multi-lane highway geometry
│   ├── sensor.ts          # 7-ray ray-casting proximity sensor
│   ├── car.ts             # 2D kinematics, collision & overtake metrics
│   ├── neural-network.ts  # Flat-vector tanh feedforward network + JSON serialization
│   ├── traffic.ts         # Deterministic training & unseen validation scenario generators
│   ├── fitness.ts         # Transparent 6-component fitness function
│   ├── genetic.ts         # Tournament selection, Node/BLX-α/Uniform crossover, adaptive Gaussian mutation, diversity
│   └── simulation.ts      # Fixed-timestep generation loop & validation evaluator
├── rendering/
│   ├── world-renderer.ts  # Dark-asphalt Canvas 2D renderer
│   ├── network-renderer.ts# Live activation & weight visualizer
│   └── chart-renderer.ts  # Evolution & genetic diversity trend chart
├── assets/
│   └── champion-brain.json# Pre-trained benchmark champion
└── main.ts                # Interactive Neuroevolution Lab UI
```

---

## Development

```bash
npm install
npm run dev        # Start local Vite dev server
npm run typecheck  # Strict TypeScript check
npm test           # Run Vitest unit test suite
npm run bench      # Run 35-gen headless GA benchmark & export champion brain
npm run build      # Production build into dist/
```

---

## License

[MIT](LICENSE)
