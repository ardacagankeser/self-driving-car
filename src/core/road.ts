import type { Segment } from "./types";

const ROAD_EXTENT = 1_000_000;

export class Road {
  readonly x: number;
  readonly width: number;
  readonly laneCount: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly borders: Segment[];

  constructor(x: number, width: number, laneCount = 3) {
    this.x = x;
    this.width = width;
    this.laneCount = laneCount;

    this.left = x - width / 2;
    this.right = x + width / 2;
    this.top = -ROAD_EXTENT;
    this.bottom = ROAD_EXTENT;

    const topLeft = { x: this.left, y: this.top };
    const topRight = { x: this.right, y: this.top };
    const bottomLeft = { x: this.left, y: this.bottom };
    const bottomRight = { x: this.right, y: this.bottom };

    this.borders = [
      [topLeft, bottomLeft],
      [topRight, bottomRight],
    ];
  }

  get laneWidth(): number {
    return this.width / this.laneCount;
  }

  getLaneCenter(laneIndex: number): number {
    const clamped = Math.max(0, Math.min(laneIndex, this.laneCount - 1));
    return this.left + this.laneWidth / 2 + clamped * this.laneWidth;
  }

  getLaneIndex(x: number): number {
    const raw = Math.floor((x - this.left) / this.laneWidth);
    return Math.max(0, Math.min(this.laneCount - 1, raw));
  }
}
