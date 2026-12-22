import type { Intersection, Point } from "./types";

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getIntersection(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
): Intersection | null {
  const tTop = (d.x - c.x) * (a.y - c.y) - (d.y - c.y) * (a.x - c.x);
  const uTop = (c.y - a.y) * (a.x - b.x) - (c.x - a.x) * (a.y - b.y);
  const bottom = (d.y - c.y) * (b.x - a.x) - (d.x - c.x) * (b.y - a.y);

  if (bottom !== 0) {
    const t = tTop / bottom;
    const u = uTop / bottom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return {
        x: lerp(a.x, b.x, t),
        y: lerp(a.y, b.y, t),
        offset: t,
      };
    }
  }

  return null;
}

export function polysIntersect(poly1: Point[], poly2: Point[]): boolean {
  for (let i = 0; i < poly1.length; i += 1) {
    const a = poly1[i];
    const b = poly1[(i + 1) % poly1.length];
    for (let j = 0; j < poly2.length; j += 1) {
      const c = poly2[j];
      const d = poly2[(j + 1) % poly2.length];
      if (getIntersection(a, b, c, d)) {
        return true;
      }
    }
  }
  return false;
}

export function createCarPolygon(
  x: number,
  y: number,
  width: number,
  height: number,
  angle: number,
): Point[] {
  const radius = Math.hypot(width, height) / 2;
  const alpha = Math.atan2(width, height);

  return [
    {
      x: x - Math.sin(angle - alpha) * radius,
      y: y - Math.cos(angle - alpha) * radius,
    },
    {
      x: x - Math.sin(angle + alpha) * radius,
      y: y - Math.cos(angle + alpha) * radius,
    },
    {
      x: x - Math.sin(Math.PI + angle - alpha) * radius,
      y: y - Math.cos(Math.PI + angle - alpha) * radius,
    },
    {
      x: x - Math.sin(Math.PI + angle + alpha) * radius,
      y: y - Math.cos(Math.PI + angle + alpha) * radius,
    },
  ];
}
