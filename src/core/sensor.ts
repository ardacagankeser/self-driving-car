import { getIntersection, lerp } from "./geometry";
import type { Intersection, Point, Segment } from "./types";

export interface SensorHost {
  x: number;
  y: number;
  angle: number;
}

export interface ObstaclePolygon {
  y: number;
  polygon: Point[];
}

export class Sensor {
  readonly rayCount: number;
  readonly rayLength: number;
  readonly raySpread: number;
  rays: Segment[] = [];
  readings: Array<Intersection | null> = [];

  constructor(rayCount = 7, rayLength = 180, raySpread = Math.PI * 0.85) {
    this.rayCount = rayCount;
    this.rayLength = rayLength;
    this.raySpread = raySpread;
  }

  update(host: SensorHost, roadBorders: Segment[], traffic: ObstaclePolygon[]): void {
    this.castRays(host);
    // Broad-phase filter: only test traffic cars within rayLength + margin vertically.
    const maxDy = this.rayLength + 70;
    const nearbyTraffic = traffic.filter((t) => Math.abs(t.y - host.y) <= maxDy);

    this.readings = this.rays.map((ray) =>
      this.getReading(ray, roadBorders, nearbyTraffic),
    );
  }

  getNormalizedOffsets(): number[] {
    return this.readings.map((reading) => (reading === null ? 0 : 1 - reading.offset));
  }

  private castRays(host: SensorHost): void {
    this.rays = [];
    for (let i = 0; i < this.rayCount; i += 1) {
      const rayAngle =
        lerp(
          this.raySpread / 2,
          -this.raySpread / 2,
          this.rayCount === 1 ? 0.5 : i / (this.rayCount - 1),
        ) + host.angle;

      const start: Point = { x: host.x, y: host.y };
      const end: Point = {
        x: host.x - Math.sin(rayAngle) * this.rayLength,
        y: host.y - Math.cos(rayAngle) * this.rayLength,
      };
      this.rays.push([start, end]);
    }
  }

  private getReading(
    ray: Segment,
    roadBorders: Segment[],
    traffic: ObstaclePolygon[],
  ): Intersection | null {
    let closest: Intersection | null = null;

    for (let i = 0; i < roadBorders.length; i += 1) {
      const touch = getIntersection(
        ray[0],
        ray[1],
        roadBorders[i][0],
        roadBorders[i][1],
      );
      if (touch && (!closest || touch.offset < closest.offset)) {
        closest = touch;
      }
    }

    for (let i = 0; i < traffic.length; i += 1) {
      const poly = traffic[i].polygon;
      for (let j = 0; j < poly.length; j += 1) {
        const touch = getIntersection(
          ray[0],
          ray[1],
          poly[j],
          poly[(j + 1) % poly.length],
        );
        if (touch && (!closest || touch.offset < closest.offset)) {
          closest = touch;
        }
      }
    }

    return closest;
  }
}
