import { describe, expect, it } from "vitest";
import { NeuralNetwork } from "../src/core/neural-network";
import { SeededRandom } from "../src/core/random";

describe("NeuralNetwork", () => {
  it("counts exact gene length for topology", () => {
    // [9, 8, 4] -> (9*8 + 8) + (8*4 + 4) = 80 + 36 = 116
    expect(NeuralNetwork.countGenes([9, 8, 4])).toBe(116);
  });

  it("produces deterministic tanh outputs in [-1, 1]", () => {
    const rng1 = new SeededRandom(42);
    const rng2 = new SeededRandom(42);
    const net1 = new NeuralNetwork([9, 8, 4], "tanh", undefined, rng1);
    const net2 = new NeuralNetwork([9, 8, 4], "tanh", undefined, rng2);

    const input = [0.2, 0.5, 0.0, 0.1, 0.8, 0.3, 0.0, 0.7, -0.1];
    const out1 = net1.feedForward(input);
    const out2 = net2.feedForward(input);

    expect(out1).toEqual(out2);
    expect(out1).toHaveLength(4);
    for (const v of out1) {
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("serializes and deserializes without losing weights", () => {
    const rng = new SeededRandom(99);
    const net = new NeuralNetwork([9, 8, 4], "tanh", undefined, rng);
    const json = net.serialize({ generation: 10, validationFitness: 4200 });
    const restored = NeuralNetwork.deserialize(json);

    expect(restored.topology).toEqual(net.topology);
    expect(restored.activation).toBe("tanh");
    const input = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.0];
    const outOrig = net.feedForward(input);
    const outRestored = restored.feedForward(input);
    for (let i = 0; i < outOrig.length; i += 1) {
      expect(outRestored[i]).toBeCloseTo(outOrig[i], 4);
    }
  });

  it("computes contiguous non-overlapping node gene slices", () => {
    const slices = NeuralNetwork.getNodeGeneSlices([9, 8, 4]);
    expect(slices).toHaveLength(12); // 8 hidden + 4 output neurons
    expect(slices[0][0]).toBe(0);
    for (let i = 1; i < slices.length; i += 1) {
      expect(slices[i][0]).toBe(slices[i - 1][1]);
    }
    expect(slices[slices.length - 1][1]).toBe(116);
  });
});
