import type { GenerationStats } from "../core/types";

export function renderTrendChart(
  ctx: CanvasRenderingContext2D,
  history: GenerationStats[],
): void {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, width, height);

  if (history.length < 2) {
    ctx.fillStyle = "#64748b";
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Waiting for generation 2+ to plot trend...", width / 2, height / 2);
    return;
  }

  const padL = 38;
  const padR = 12;
  const padT = 18;
  const padB = 20;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  let maxFit = 100;
  let maxDiv = 0.5;
  for (const h of history) {
    if (h.bestFitness > maxFit) maxFit = h.bestFitness;
    if (h.validationFitness > maxFit) maxFit = h.validationFitness;
    if (h.diversity > maxDiv) maxDiv = h.diversity;
  }

  // Horizontal grid lines.
  ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#64748b";
  ctx.font = "9px ui-monospace, monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";

  for (let i = 0; i <= 3; i += 1) {
    const ratio = i / 3;
    const y = padT + plotH * (1 - ratio);
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
    ctx.fillText(Math.round(maxFit * ratio).toString(), padL - 4, y);
  }

  const plotSeries = (
    values: number[],
    maxVal: number,
    color: string,
    dashed = false,
  ) => {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = dashed ? 1.4 : 2;
    ctx.setLineDash(dashed ? [4, 3] : []);

    for (let i = 0; i < values.length; i += 1) {
      const x = padL + (i / (values.length - 1)) * plotW;
      const y = padT + plotH * (1 - Math.min(1, values[i] / maxVal));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  };

  // Avg fitness (slate-blue), Validation fitness (emerald), Best fitness (cyan), Diversity (amber dashed).
  plotSeries(
    history.map((h) => h.avgFitness),
    maxFit,
    "#60a5fa",
  );
  plotSeries(
    history.map((h) => h.validationFitness),
    maxFit,
    "#34d399",
  );
  plotSeries(
    history.map((h) => h.bestFitness),
    maxFit,
    "#22d3ee",
  );
  plotSeries(
    history.map((h) => h.diversity),
    maxDiv,
    "#fbbf24",
    true,
  );

  // Legend.
  const items: Array<[string, string]> = [
    ["Best", "#22d3ee"],
    ["Val", "#34d399"],
    ["Avg", "#60a5fa"],
    ["Div", "#fbbf24"],
  ];
  let lx = padL;
  ctx.font = "10px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  for (const [label, color] of items) {
    ctx.fillStyle = color;
    ctx.fillRect(lx, 4, 8, 8);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(label, lx + 11, 3);
    lx += 48;
  }
}
