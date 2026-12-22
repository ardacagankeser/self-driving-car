import type { SeededRandom } from "./random";
import type { ActivationType, SerializedBrain } from "./types";

export type LayerSnapshot = {
  inputs: number[];
  outputs: number[];
  biases: number[];
  weights: number[][];
};

/**
 * Pure from-scratch feedforward neural network backed by a flat gene vector.
 * Using a flat vector makes GA crossover, Gaussian mutation, diversity distance,
 * and serialization fast, exact, and bug-free.
 */
export class NeuralNetwork {
  readonly topology: number[];
  readonly activation: ActivationType;
  readonly genes: number[];
  readonly layerSnapshots: LayerSnapshot[];

  constructor(
    topology: number[],
    activation: ActivationType = "tanh",
    genes?: number[],
    rng?: SeededRandom,
  ) {
    if (topology.length < 2) {
      throw new Error("Topology must have at least an input and output layer.");
    }

    this.topology = [...topology];
    this.activation = activation;

    const totalGenes = NeuralNetwork.countGenes(topology);
    if (genes) {
      if (genes.length !== totalGenes) {
        throw new Error(
          `Expected ${totalGenes} genes for topology [${topology.join(",")}], got ${genes.length}.`,
        );
      }
      this.genes = [...genes];
    } else {
      this.genes = new Array<number>(totalGenes);
      this.initXavier(rng);
    }

    this.layerSnapshots = this.buildEmptySnapshots();
    this.syncWeightsToSnapshots();
  }

  static countGenes(topology: number[]): number {
    let count = 0;
    for (let l = 0; l < topology.length - 1; l += 1) {
      const fanIn = topology[l];
      const fanOut = topology[l + 1];
      count += fanIn * fanOut + fanOut; // weights + biases
    }
    return count;
  }

  /**
   * Returns gene index ranges [start, end) for each neuron (its incoming weights + bias).
   * Used by Node-level Crossover to preserve hidden neuron feature detectors.
   */
  static getNodeGeneSlices(topology: number[]): Array<[number, number]> {
    const slices: Array<[number, number]> = [];
    let offset = 0;
    for (let l = 0; l < topology.length - 1; l += 1) {
      const fanIn = topology[l];
      const fanOut = topology[l + 1];
      for (let outIdx = 0; outIdx < fanOut; outIdx += 1) {
        const start = offset;
        const end = offset + fanIn + 1; // fanIn incoming weights + 1 bias
        slices.push([start, end]);
        offset = end;
      }
    }
    return slices;
  }

  feedForward(givenInputs: number[]): number[] {
    let current = givenInputs;
    let offset = 0;

    for (let l = 0; l < this.topology.length - 1; l += 1) {
      const fanIn = this.topology[l];
      const fanOut = this.topology[l + 1];
      const isOutputLayer = l === this.topology.length - 2;
      const snap = this.layerSnapshots[l];

      for (let i = 0; i < fanIn; i += 1) {
        snap.inputs[i] = current[i] ?? 0;
      }

      const next = new Array<number>(fanOut);
      for (let o = 0; o < fanOut; o += 1) {
        let sum = 0;
        for (let i = 0; i < fanIn; i += 1) {
          sum += snap.inputs[i] * this.genes[offset + i];
        }
        const bias = this.genes[offset + fanIn];
        offset += fanIn + 1;

        const z = sum + bias;
        if (this.activation === "step") {
          next[o] = z > 0 ? 1 : 0;
        } else if (isOutputLayer) {
          // Output in [-1, 1]; callers threshold at > 0 for discrete keys.
          next[o] = Math.tanh(z);
        } else {
          next[o] = Math.tanh(z);
        }
        snap.outputs[o] = next[o];
      }

      current = next;
    }

    return current;
  }

  clone(): NeuralNetwork {
    return new NeuralNetwork(this.topology, this.activation, this.genes);
  }

  serialize(metadata?: SerializedBrain["metadata"]): SerializedBrain {
    return {
      version: 2,
      topology: [...this.topology],
      activation: this.activation,
      genes: this.genes.map((g) => Number(g.toFixed(6))),
      metadata,
    };
  }

  static deserialize(data: SerializedBrain): NeuralNetwork {
    if (
      !data ||
      data.version !== 2 ||
      !Array.isArray(data.topology) ||
      !Array.isArray(data.genes)
    ) {
      throw new Error("Invalid serialized brain format.");
    }
    return new NeuralNetwork(data.topology, data.activation ?? "tanh", data.genes);
  }

  private initXavier(rng?: SeededRandom): void {
    let offset = 0;
    for (let l = 0; l < this.topology.length - 1; l += 1) {
      const fanIn = this.topology[l];
      const fanOut = this.topology[l + 1];
      const limit = Math.sqrt(6 / (fanIn + fanOut));

      for (let o = 0; o < fanOut; o += 1) {
        for (let i = 0; i < fanIn; i += 1) {
          const r = rng ? rng.next() : Math.random();
          this.genes[offset + i] = (r * 2 - 1) * limit;
        }
        const rb = rng ? rng.next() : Math.random();
        this.genes[offset + fanIn] = (rb * 2 - 1) * 0.4;
        offset += fanIn + 1;
      }
    }
  }

  private buildEmptySnapshots(): LayerSnapshot[] {
    const snapshots: LayerSnapshot[] = [];
    for (let l = 0; l < this.topology.length - 1; l += 1) {
      const fanIn = this.topology[l];
      const fanOut = this.topology[l + 1];
      snapshots.push({
        inputs: new Array<number>(fanIn).fill(0),
        outputs: new Array<number>(fanOut).fill(0),
        biases: new Array<number>(fanOut).fill(0),
        weights: Array.from({ length: fanIn }, () => new Array<number>(fanOut).fill(0)),
      });
    }
    return snapshots;
  }

  private syncWeightsToSnapshots(): void {
    let offset = 0;
    for (let l = 0; l < this.topology.length - 1; l += 1) {
      const fanIn = this.topology[l];
      const fanOut = this.topology[l + 1];
      const snap = this.layerSnapshots[l];

      for (let o = 0; o < fanOut; o += 1) {
        for (let i = 0; i < fanIn; i += 1) {
          snap.weights[i][o] = this.genes[offset + i];
        }
        snap.biases[o] = this.genes[offset + fanIn];
        offset += fanIn + 1;
      }
    }
  }
}
