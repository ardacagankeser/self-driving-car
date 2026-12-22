import { clamp, lerp } from "../core/geometry";
import type { LayerSnapshot, NeuralNetwork } from "../core/neural-network";

const OUTPUT_LABELS = ["↑", "←", "→", "↓"];

export function renderNetwork(
  ctx: CanvasRenderingContext2D,
  network: NeuralNetwork | null,
  timeMs: number,
): void {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, width, height);

  if (!network) {
    ctx.fillStyle = "#64748b";
    ctx.font = "13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Manual Drive (No Neural Network)", width / 2, height / 2);
    return;
  }

  const marginX = 28;
  const marginY = 26;
  const drawW = width - marginX * 2;
  const drawH = height - marginY * 2;
  const layers = network.layerSnapshots;
  const levelH = drawH / layers.length;

  ctx.save();
  ctx.lineDashOffset = -timeMs / 60;

  for (let i = layers.length - 1; i >= 0; i -= 1) {
    const levelTop =
      marginY +
      lerp(
        drawH - levelH,
        0,
        layers.length === 1 ? 0.5 : i / (layers.length - 1),
      );
    drawLayer(
      ctx,
      layers[i],
      marginX,
      levelTop,
      drawW,
      levelH,
      i === layers.length - 1 ? OUTPUT_LABELS : [],
      i === 0,
    );
  }

  ctx.restore();
}

function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: LayerSnapshot,
  left: number,
  top: number,
  width: number,
  height: number,
  outputLabels: string[],
  isFirstLayer: boolean,
): void {
  const right = left + width;
  const bottom = top + height;
  const { inputs, outputs, weights, biases } = layer;

  // Draw weighted connections.
  ctx.setLineDash([6, 4]);
  for (let i = 0; i < inputs.length; i += 1) {
    const x1 = getNodeX(inputs.length, i, left, right);
    for (let j = 0; j < outputs.length; j += 1) {
      const w = weights[i][j];
      const absW = Math.min(1, Math.abs(w) / 2.2);
      if (absW < 0.08) continue;

      const x2 = getNodeX(outputs.length, j, left, right);
      ctx.beginPath();
      ctx.moveTo(x1, bottom);
      ctx.lineTo(x2, top);
      ctx.lineWidth = 0.8 + absW * 1.8;
      ctx.strokeStyle = weightColor(w, 0.18 + absW * 0.65);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);

  const nodeRadius = 11;

  // Input nodes (only draw labels on bottom-most layer).
  for (let i = 0; i < inputs.length; i += 1) {
    const x = getNodeX(inputs.length, i, left, right);
    drawNode(ctx, x, bottom, nodeRadius, inputs[i], null, null);
    if (isFirstLayer) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "9px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const label =
        i < inputs.length - 2
          ? `S${i + 1}`
          : i === inputs.length - 2
            ? "SPD"
            : "ANG";
      ctx.fillText(label, x, bottom + nodeRadius + 3);
    }
  }

  // Output / hidden nodes.
  for (let j = 0; j < outputs.length; j += 1) {
    const x = getNodeX(outputs.length, j, left, right);
    const label = outputLabels[j] ?? null;
    drawNode(ctx, x, top, nodeRadius, outputs[j], biases[j], label);
  }
}

function drawNode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  value: number,
  bias: number | null,
  label: string | null,
): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#020617";
  ctx.fill();

  const intensity = clamp(Math.abs(value), 0, 1);
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.72, 0, Math.PI * 2);
  ctx.fillStyle =
    value >= 0
      ? `rgba(34, 211, 238, ${0.15 + intensity * 0.85})`
      : `rgba(244, 63, 94, ${0.15 + intensity * 0.85})`;
  ctx.fill();

  if (bias !== null) {
    ctx.beginPath();
    ctx.lineWidth = 1.6;
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = weightColor(bias, 0.8);
    ctx.stroke();
  }

  if (label) {
    ctx.fillStyle = value > 0 ? "#020617" : "#e2e8f0";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y + 0.5);
  }
}

function getNodeX(count: number, index: number, left: number, right: number): number {
  return lerp(left, right, count <= 1 ? 0.5 : index / (count - 1));
}

function weightColor(value: number, alpha: number): string {
  return value >= 0
    ? `rgba(34, 211, 238, ${alpha})`
    : `rgba(251, 113, 133, ${alpha})`;
}
