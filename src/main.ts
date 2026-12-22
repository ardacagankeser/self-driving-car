import championBrainData from "./assets/champion-brain.json";
import { defaultSimulationConfig } from "./core/config";
import { NeuralNetwork } from "./core/neural-network";
import { Simulation } from "./core/simulation";
import type { CrossoverStrategy, SerializedBrain } from "./core/types";
import { renderTrendChart } from "./rendering/chart-renderer";
import { renderNetwork } from "./rendering/network-renderer";
import { renderWorld } from "./rendering/world-renderer";
import "./styles.css";

const STORAGE_KEY = "self-driving-car:saved-brain:v2";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) {
  throw new Error("Root #app element not found.");
}

app.innerHTML = `
  <div class="lab-shell">
    <aside class="sidebar">
      <div class="brand">
        <h1>Neuroevolution Lab</h1>
        <p>From-scratch Genetic Algorithm + Neural Net</p>
      </div>

      <section class="card">
        <h2>Mode</h2>
        <button id="watchChampionBtn" class="primary" type="button">▶ Watch Trained Champion</button>
        <div class="segmented">
          <button type="button" data-mode="train" class="active">Train GA</button>
          <button type="button" data-mode="champion">Champion</button>
          <button type="button" data-mode="manual">Manual</button>
        </div>
      </section>

      <section class="card">
        <h2>Playback</h2>
        <div class="btn-grid">
          <button id="pauseBtn" type="button">⏸ Pause</button>
          <button id="stepBtn" type="button">⏭ Step</button>
          <button id="nextGenBtn" type="button">⏩ Next Gen</button>
          <button id="resetBtn" type="button">↻ Reset</button>
        </div>
        <div class="segmented five">
          <button type="button" data-speed="1" class="active">1x</button>
          <button type="button" data-speed="2">2x</button>
          <button type="button" data-speed="5">5x</button>
          <button type="button" data-speed="15">15x</button>
          <button type="button" data-speed="50">50x</button>
        </div>
      </section>

      <section class="card">
        <h2>Genetic Algorithm</h2>
        <div class="field">
          <div class="field-header">
            <label for="crossoverSelect">Crossover</label>
          </div>
          <select id="crossoverSelect">
            <option value="node" selected>Node-level (Neuron)</option>
            <option value="blx-alpha">BLX-α (Blend)</option>
            <option value="uniform">Uniform (50/50)</option>
          </select>
        </div>

        <div class="field">
          <div class="field-header">
            <label for="popSlider">Population</label>
            <output id="popVal">160</output>
          </div>
          <input id="popSlider" type="range" min="40" max="300" step="20" value="160" />
        </div>

        <div class="field">
          <div class="field-header">
            <label for="mutRateSlider">Mutation Rate</label>
            <output id="mutRateVal">14%</output>
          </div>
          <input id="mutRateSlider" type="range" min="0.02" max="0.40" step="0.02" value="0.14" />
        </div>

        <div class="field">
          <div class="field-header">
            <label for="sigmaSlider">Gaussian σ</label>
            <output id="sigmaVal">0.25</output>
          </div>
          <input id="sigmaSlider" type="range" min="0.05" max="0.60" step="0.05" value="0.25" />
        </div>

        <label class="toggle-row">
          <span>Adaptive Mutation</span>
          <input id="adaptiveToggle" type="checkbox" checked />
        </label>
      </section>

      <section class="card">
        <h2>Brain Persistence</h2>
        <div class="btn-grid">
          <button id="saveLocalBtn" type="button">💾 Save Local</button>
          <button id="loadLocalBtn" type="button">📂 Load Local</button>
          <button id="exportJsonBtn" type="button">⬇ Export JSON</button>
          <button id="importJsonBtn" type="button">⬆ Import JSON</button>
        </div>
        <input id="importFileInput" type="file" accept="application/json" hidden />
        <div id="statusToast" class="status-toast"></div>
      </section>

      <section class="card">
        <h2>View</h2>
        <label class="toggle-row">
          <span>Show Population</span>
          <input id="showAllToggle" type="checkbox" checked />
        </label>
        <label class="toggle-row">
          <span>Show Sensors</span>
          <input id="showSensorsToggle" type="checkbox" checked />
        </label>
        <label class="toggle-row">
          <span>Show Traffic</span>
          <input id="showTrafficToggle" type="checkbox" checked />
        </label>
      </section>
    </aside>

    <main class="stage">
      <canvas id="worldCanvas" class="world-canvas"></canvas>
      <div class="stage-hud">
        <span class="badge" id="modeBadge">Mode: <strong>Train GA</strong></span>
        <span class="badge" id="scenarioBadge">Scenario: <strong>Gen #1</strong></span>
      </div>
    </main>

    <aside class="inspector">
      <section class="card">
        <h2>Live Neural Network <span>tanh · [9, 8, 4]</span></h2>
        <canvas id="networkCanvas" class="network-canvas"></canvas>
      </section>

      <section class="card">
        <h2>Telemetry</h2>
        <dl class="metric-grid">
          <div class="metric-box"><dt>Gen</dt><dd id="genVal">1</dd></div>
          <div class="metric-box"><dt>Alive</dt><dd id="aliveVal">160</dd></div>
          <div class="metric-box"><dt>Overtakes</dt><dd id="overtakesVal">0</dd></div>
          <div class="metric-box"><dt>Live Best</dt><dd id="bestFitVal">0</dd></div>
          <div class="metric-box"><dt>Val Champ</dt><dd id="champVal">0</dd></div>
          <div class="metric-box"><dt>Tick</dt><dd id="tickVal">0</dd></div>
        </dl>
      </section>

      <section class="card">
        <h2>Fitness Breakdown (Focused Car)</h2>
        <div id="breakdownList" class="breakdown-list"></div>
      </section>

      <section class="card">
        <h2>Evolution Trend</h2>
        <canvas id="trendCanvas" class="trend-canvas"></canvas>
      </section>

      <section class="card">
        <h2>Generation History</h2>
        <div class="history-wrap">
          <table>
            <thead>
              <tr>
                <th>Gen</th>
                <th>Best</th>
                <th>Val</th>
                <th>Pass</th>
                <th>Div</th>
              </tr>
            </thead>
            <tbody id="historyBody"></tbody>
          </table>
        </div>
      </section>
    </aside>
  </div>
`;

const worldCanvas = document.querySelector<HTMLCanvasElement>("#worldCanvas")!;
const networkCanvas = document.querySelector<HTMLCanvasElement>("#networkCanvas")!;
const trendCanvas = document.querySelector<HTMLCanvasElement>("#trendCanvas")!;
const worldCtx = worldCanvas.getContext("2d")!;
const networkCtx = networkCanvas.getContext("2d")!;
const trendCtx = trendCanvas.getContext("2d")!;

const sim = new Simulation(defaultSimulationConfig);

let paused = false;
let speedMultiplier = 1;
let showAllCars = true;
let showSensors = true;
let showTraffic = true;
let lastHistoryLength = -1;

const statusToast = document.querySelector<HTMLDivElement>("#statusToast")!;
function showStatus(msg: string): void {
  statusToast.textContent = msg;
  window.setTimeout(() => {
    if (statusToast.textContent === msg) statusToast.textContent = "";
  }, 3200);
}

// Keyboard listeners for Manual mode.
const pressedKeys = new Set<string>();
window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d"].includes(e.key)) {
    pressedKeys.add(e.key);
  }
});
window.addEventListener("keyup", (e) => {
  pressedKeys.delete(e.key);
});

function syncManualControls(): void {
  if (sim.mode !== "manual" || !sim.cars[0]) return;
  const c = sim.cars[0].controls;
  c.forward = pressedKeys.has("ArrowUp") || pressedKeys.has("w");
  c.reverse = pressedKeys.has("ArrowDown") || pressedKeys.has("s");
  c.left = pressedKeys.has("ArrowLeft") || pressedKeys.has("a");
  c.right = pressedKeys.has("ArrowRight") || pressedKeys.has("d");
}

function updateModeButtons(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === sim.mode);
  });
  const modeLabel =
    sim.mode === "train"
      ? "Train GA"
      : sim.mode === "champion"
        ? "Champion Replay"
        : "Manual (Arrows / WASD)";
  document.querySelector("#modeBadge")!.innerHTML = `Mode: <strong>${modeLabel}</strong>`;
}

// Wire mode buttons.
document.querySelector("#watchChampionBtn")!.addEventListener("click", () => {
  const brain =
    sim.championBrain ??
    NeuralNetwork.deserialize(championBrainData as SerializedBrain);
  sim.startChampionReplay(brain);
  paused = false;
  speedMultiplier = 1;
  updateSpeedButtons();
  updateModeButtons();
  showStatus("Running trained champion on unseen validation track.");
});

document.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const mode = btn.dataset.mode;
    if (mode === "train") {
      sim.resetTraining();
    } else if (mode === "champion") {
      const brain =
        sim.championBrain ??
        NeuralNetwork.deserialize(championBrainData as SerializedBrain);
      sim.startChampionReplay(brain);
    } else if (mode === "manual") {
      sim.startManualMode();
    }
    paused = false;
    updateModeButtons();
  });
});

// Playback buttons.
const pauseBtn = document.querySelector<HTMLButtonElement>("#pauseBtn")!;
pauseBtn.addEventListener("click", () => {
  paused = !paused;
  pauseBtn.textContent = paused ? "▶ Resume" : "⏸ Pause";
});

document.querySelector("#stepBtn")!.addEventListener("click", () => {
  paused = true;
  pauseBtn.textContent = "▶ Resume";
  syncManualControls();
  sim.tick();
});

document.querySelector("#nextGenBtn")!.addEventListener("click", () => {
  sim.forceNextGeneration();
});

document.querySelector("#resetBtn")!.addEventListener("click", () => {
  if (sim.mode === "train") {
    sim.resetTraining();
  } else if (sim.mode === "champion") {
    const brain =
      sim.championBrain ??
      NeuralNetwork.deserialize(championBrainData as SerializedBrain);
    sim.startChampionReplay(brain);
  } else {
    sim.startManualMode();
  }
  paused = false;
  pauseBtn.textContent = "⏸ Pause";
});

function updateSpeedButtons(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-speed]").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.speed) === speedMultiplier);
  });
}

document.querySelectorAll<HTMLButtonElement>("[data-speed]").forEach((btn) => {
  btn.addEventListener("click", () => {
    speedMultiplier = Number(btn.dataset.speed);
    updateSpeedButtons();
  });
});

// GA Hyperparameter controls.
const crossoverSelect = document.querySelector<HTMLSelectElement>("#crossoverSelect")!;
crossoverSelect.addEventListener("change", () => {
  sim.config.ga.crossoverStrategy = crossoverSelect.value as CrossoverStrategy;
  showStatus(`Crossover set to ${crossoverSelect.value}`);
});

const popSlider = document.querySelector<HTMLInputElement>("#popSlider")!;
const popVal = document.querySelector<HTMLOutputElement>("#popVal")!;
popSlider.addEventListener("input", () => {
  const v = Number(popSlider.value);
  popVal.textContent = String(v);
  sim.config.ga.populationSize = v;
});

const mutRateSlider = document.querySelector<HTMLInputElement>("#mutRateSlider")!;
const mutRateVal = document.querySelector<HTMLOutputElement>("#mutRateVal")!;
mutRateSlider.addEventListener("input", () => {
  const v = Number(mutRateSlider.value);
  mutRateVal.textContent = `${Math.round(v * 100)}%`;
  sim.config.ga.mutationRate = v;
});

const sigmaSlider = document.querySelector<HTMLInputElement>("#sigmaSlider")!;
const sigmaVal = document.querySelector<HTMLOutputElement>("#sigmaVal")!;
sigmaSlider.addEventListener("input", () => {
  const v = Number(sigmaSlider.value);
  sigmaVal.textContent = v.toFixed(2);
  sim.config.ga.mutationSigma = v;
});

const adaptiveToggle = document.querySelector<HTMLInputElement>("#adaptiveToggle")!;
adaptiveToggle.addEventListener("change", () => {
  sim.config.ga.adaptiveMutation = adaptiveToggle.checked;
});

// View toggles.
document.querySelector<HTMLInputElement>("#showAllToggle")!.addEventListener("change", (e) => {
  showAllCars = (e.target as HTMLInputElement).checked;
});
document.querySelector<HTMLInputElement>("#showSensorsToggle")!.addEventListener("change", (e) => {
  showSensors = (e.target as HTMLInputElement).checked;
});
document.querySelector<HTMLInputElement>("#showTrafficToggle")!.addEventListener("change", (e) => {
  showTraffic = (e.target as HTMLInputElement).checked;
});

// Brain Save / Load / Export / Import.
function getCurrentBestBrain(): NeuralNetwork | null {
  return sim.championBrain ?? sim.bestCar.brain;
}

document.querySelector("#saveLocalBtn")!.addEventListener("click", () => {
  const brain = getCurrentBestBrain();
  if (!brain) return showStatus("No brain to save.");
  const payload = brain.serialize({
    generation: sim.generation,
    validationFitness: Math.round(sim.championValidationFitness),
    validationOvertakes: sim.championValidationOvertakes,
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  showStatus("Saved champion brain to localStorage.");
});

document.querySelector("#loadLocalBtn")!.addEventListener("click", () => {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return showStatus("No brain found in localStorage.");
  try {
    const parsed = JSON.parse(raw) as SerializedBrain;
    sim.startChampionReplay(parsed);
    updateModeButtons();
    showStatus("Loaded brain from localStorage.");
  } catch {
    showStatus("Invalid saved brain data.");
  }
});

document.querySelector("#exportJsonBtn")!.addEventListener("click", () => {
  const brain = getCurrentBestBrain();
  if (!brain) return showStatus("No brain to export.");
  const payload = brain.serialize({
    generation: sim.generation,
    validationFitness: Math.round(sim.championValidationFitness),
    validationOvertakes: sim.championValidationOvertakes,
  });
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `champion-gen-${sim.generation}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showStatus("Exported brain JSON.");
});

const importFileInput = document.querySelector<HTMLInputElement>("#importFileInput")!;
document.querySelector("#importJsonBtn")!.addEventListener("click", () => {
  importFileInput.click();
});
importFileInput.addEventListener("change", async () => {
  const file = importFileInput.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text) as SerializedBrain;
    sim.startChampionReplay(parsed);
    updateModeButtons();
    showStatus(`Imported ${file.name}`);
  } catch {
    showStatus("Failed to import JSON brain.");
  } finally {
    importFileInput.value = "";
  }
});

// Resize canvases cleanly to display size.
function resizeCanvases(): void {
  const resize = (canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(100, Math.floor(rect.width));
    const h = Math.max(100, Math.floor(rect.height));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };
  resize(worldCanvas);
  resize(networkCanvas);
  resize(trendCanvas);
}

window.addEventListener("resize", resizeCanvases);
resizeCanvases();

function renderBreakdown(): void {
  const b = sim.bestBreakdown;
  const rows: Array<[string, number, boolean]> = [
    ["Distance", b.distanceReward, true],
    ["Overtakes", b.overtakeReward, true],
    ["Pace", b.paceReward, true],
    ["Collision", -b.collisionPenalty, false],
    ["Stall/Tail", -b.stallAndTailgatePenalty, false],
    ["Steering", -b.steeringPenalty, false],
  ];
  const maxAbs = Math.max(100, ...rows.map((r) => Math.abs(r[1])));
  const container = document.querySelector("#breakdownList")!;
  container.innerHTML = rows
    .map(([label, val, pos]) => {
      const pct = Math.min(100, (Math.abs(val) / maxAbs) * 100);
      const sign = val > 0 ? "+" : "";
      return `
        <div class="breakdown-row">
          <span>${label}</span>
          <div class="bar-track">
            <div class="bar-fill ${pos ? "pos" : "neg"}" style="width:${pct.toFixed(1)}%"></div>
          </div>
          <span class="breakdown-val">${sign}${Math.round(val)}</span>
        </div>
      `;
    })
    .join("");
}

function renderHistoryTable(): void {
  if (sim.history.length === lastHistoryLength) return;
  lastHistoryLength = sim.history.length;
  const tbody = document.querySelector("#historyBody")!;
  const recent = [...sim.history].reverse().slice(0, 30);
  tbody.innerHTML = recent
    .map(
      (h) => `
      <tr>
        <td>#${h.generation}</td>
        <td>${Math.round(h.bestFitness)}</td>
        <td>${Math.round(h.validationFitness)}</td>
        <td>${h.validationOvertakes}</td>
        <td>${h.diversity.toFixed(2)}</td>
      </tr>
    `,
    )
    .join("");
  renderTrendChart(trendCtx, sim.history);
}

function updateTelemetry(): void {
  document.querySelector("#genVal")!.textContent = String(sim.generation);
  document.querySelector("#aliveVal")!.textContent = `${sim.aliveCount}/${sim.cars.length}`;
  document.querySelector("#overtakesVal")!.textContent = String(sim.bestCar.metrics.overtakes);
  document.querySelector("#bestFitVal")!.textContent = String(Math.round(sim.bestLiveFitness));
  document.querySelector("#champVal")!.textContent = Number.isFinite(sim.championValidationFitness)
    ? String(Math.round(sim.championValidationFitness))
    : "—";
  document.querySelector("#tickVal")!.textContent = String(sim.tickInGeneration);
  document.querySelector("#scenarioBadge")!.innerHTML =
    `Scenario: <strong>${sim.currentScenario.name}</strong>`;
}

function frame(timeMs: number): void {
  resizeCanvases();

  if (!paused) {
    syncManualControls();
    const steps = sim.mode === "manual" ? 1 : speedMultiplier;
    sim.tickMany(steps);
  }

  renderWorld(worldCtx, sim.road, sim.cars, sim.bestCar, sim.traffic, {
    showAllCars,
    showSensors,
    showTraffic,
  });
  renderNetwork(networkCtx, sim.bestCar.brain, timeMs);
  updateTelemetry();
  renderBreakdown();
  renderHistoryTable();

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
