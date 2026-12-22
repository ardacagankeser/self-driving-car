import type { Car } from "../core/car";
import { lerp } from "../core/geometry";
import type { Road } from "../core/road";

export type WorldRenderOptions = {
  showAllCars: boolean;
  showSensors: boolean;
  showTraffic: boolean;
};

export function renderWorld(
  ctx: CanvasRenderingContext2D,
  road: Road,
  cars: Car[],
  bestCar: Car,
  traffic: Car[],
  options: WorldRenderOptions,
): void {
  const { width, height } = ctx.canvas;

  // Deep slate asphalt backdrop.
  ctx.fillStyle = "#0b1120";
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  const scaleX = width / (road.width / 0.88);
  const scale = Math.min(scaleX, 1.55);
  const offsetX = (width - (road.width / 0.88) * scale) / 2;

  ctx.translate(offsetX, 0);
  ctx.scale(scale, scale);

  const cameraY = -bestCar.y + (height / scale) * 0.72;
  ctx.translate(0, cameraY);

  drawRoad(ctx, road, bestCar.y - 1200, bestCar.y + 800);

  if (options.showTraffic) {
    for (let i = 0; i < traffic.length; i += 1) {
      drawCar(ctx, traffic[i], "#f97316", "#7c2d12", 1, false);
    }
  }

  if (options.showAllCars) {
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      if (car === bestCar) continue;
      if (car.damaged) {
        drawCar(ctx, car, "#ef4444", "#7f1d1d", 0.14, false);
      } else {
        drawCar(ctx, car, "#38bdf8", "#0c4a6e", 0.25, false);
      }
    }
  }

  // Highlight best / focused car.
  const bestFill = bestCar.damaged ? "#ef4444" : "#22d3ee";
  const bestStroke = bestCar.damaged ? "#fca5a5" : "#ecfeff";
  drawCar(ctx, bestCar, bestFill, bestStroke, 1, options.showSensors);

  ctx.restore();
}

function drawRoad(
  ctx: CanvasRenderingContext2D,
  road: Road,
  minY: number,
  maxY: number,
): void {
  // Road surface.
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(road.left, minY, road.width, maxY - minY);

  // Subtle shoulder glow.
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.strokeRect(road.left, minY, road.width, maxY - minY);

  // Dashed lane lines.
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(226, 232, 240, 0.45)";
  ctx.setLineDash([24, 24]);

  for (let i = 1; i < road.laneCount; i += 1) {
    const x = lerp(road.left, road.right, i / road.laneCount);
    ctx.beginPath();
    ctx.moveTo(x, minY);
    ctx.lineTo(x, maxY);
    ctx.stroke();
  }

  ctx.setLineDash([]);

  // Outer road borders.
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#e2e8f0";
  for (const border of road.borders) {
    ctx.beginPath();
    ctx.moveTo(border[0].x, minY);
    ctx.lineTo(border[1].x, maxY);
    ctx.stroke();
  }
}

function drawCar(
  ctx: CanvasRenderingContext2D,
  car: Car,
  fill: string,
  stroke: string,
  alpha: number,
  drawSensors: boolean,
): void {
  if (drawSensors && car.sensor) {
    drawSensorRays(ctx, car);
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(car.x, car.y);
  ctx.rotate(-car.angle);

  const w = car.width;
  const h = car.height;
  const r = 6;

  // Car body (rounded rectangle).
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = stroke;
  ctx.stroke();

  // Windshield.
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.beginPath();
  ctx.roundRect(-w * 0.34, -h * 0.24, w * 0.68, h * 0.26, 3);
  ctx.fill();

  // Headlights.
  ctx.fillStyle = "#fef08a";
  ctx.fillRect(-w * 0.36, -h / 2 + 1, w * 0.2, 3);
  ctx.fillRect(w * 0.16, -h / 2 + 1, w * 0.2, 3);

  // Taillights.
  ctx.fillStyle = "#f43f5e";
  ctx.fillRect(-w * 0.36, h / 2 - 4, w * 0.2, 3);
  ctx.fillRect(w * 0.16, h / 2 - 4, w * 0.2, 3);

  ctx.restore();
}

function drawSensorRays(ctx: CanvasRenderingContext2D, car: Car): void {
  const sensor = car.sensor;
  if (!sensor) return;

  for (let i = 0; i < sensor.rays.length; i += 1) {
    const ray = sensor.rays[i];
    const reading = sensor.readings[i];
    const hitPoint = reading ?? ray[1];

    // Clear portion of ray.
    ctx.beginPath();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = reading
      ? "rgba(250, 204, 21, 0.85)"
      : "rgba(56, 189, 248, 0.35)";
    ctx.moveTo(ray[0].x, ray[0].y);
    ctx.lineTo(hitPoint.x, hitPoint.y);
    ctx.stroke();

    // Occluded portion beyond obstacle.
    if (reading) {
      ctx.beginPath();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(244, 63, 94, 0.35)";
      ctx.moveTo(hitPoint.x, hitPoint.y);
      ctx.lineTo(ray[1].x, ray[1].y);
      ctx.stroke();

      // Contact dot.
      ctx.beginPath();
      ctx.arc(hitPoint.x, hitPoint.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = "#f43f5e";
      ctx.fill();
    }
  }
}
