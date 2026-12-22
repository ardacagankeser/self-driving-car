import { clamp, createCarPolygon, polysIntersect } from "./geometry";
import { NeuralNetwork } from "./neural-network";
import { Sensor } from "./sensor";
import type { CarControls, CarMetrics, ControlType, Point, Segment } from "./types";

export class Car {
  readonly id: number;
  x: number;
  y: number;
  readonly startY: number;
  readonly width: number;
  readonly height: number;
  readonly controlType: ControlType;
  readonly maxSpeed: number;

  speed = 0;
  readonly acceleration = 0.2;
  readonly friction = 0.05;
  angle = 0;
  damaged = false;
  damageReason: "none" | "border" | "traffic" | "stall" = "none";

  controls: CarControls = {
    forward: false,
    left: false,
    right: false,
    reverse: false,
  };

  polygon: Point[];
  sensor: Sensor | null = null;
  brain: NeuralNetwork | null = null;
  metrics: CarMetrics;

  private lastSteerDirection = 0;
  private consecutiveStallTicks = 0;
  private bestY: number;
  private readonly passedTrafficIds = new Set<number>();

  constructor(options: {
    id: number;
    x: number;
    y: number;
    width: number;
    height: number;
    controlType: ControlType;
    maxSpeed: number;
    sensorRayCount?: number;
    sensorRayLength?: number;
    sensorRaySpread?: number;
    brain?: NeuralNetwork;
  }) {
    this.id = options.id;
    this.x = options.x;
    this.y = options.y;
    this.startY = options.y;
    this.bestY = options.y;
    this.width = options.width;
    this.height = options.height;
    this.controlType = options.controlType;
    this.maxSpeed = options.maxSpeed;

    if (options.controlType === "DUMMY") {
      this.controls.forward = true;
    } else {
      this.sensor = new Sensor(
        options.sensorRayCount ?? 7,
        options.sensorRayLength ?? 185,
        options.sensorRaySpread ?? Math.PI * 0.85,
      );
      this.brain = options.brain ?? null;
    }

    this.polygon = createCarPolygon(this.x, this.y, this.width, this.height, this.angle);
    this.metrics = {
      ticks: 0,
      distance: 0,
      overtakes: 0,
      speedSum: 0,
      steeringChanges: 0,
      stallTicks: 0,
      tailgateTicks: 0,
      reverseTicks: 0,
      laneCenterTicks: 0,
    };
  }

  update(
    roadBorders: Segment[],
    traffic: Car[],
    maxStallTicks = 160,
  ): void {
    if (this.damaged) {
      return;
    }

    if (this.controlType === "AI" && this.sensor && this.brain) {
      this.sensor.update(this, roadBorders, traffic);
      const sensorInputs = this.sensor.getNormalizedOffsets();
      const normalizedSpeed = clamp(this.speed / this.maxSpeed, -1, 1);
      const normalizedAngle = clamp(this.angle / (Math.PI / 2), -1, 1);
      const inputs = [...sensorInputs, normalizedSpeed, normalizedAngle];

      const outputs = this.brain.feedForward(inputs);
      this.controls.forward = outputs[0] > 0;
      this.controls.left = outputs[1] > 0;
      this.controls.right = outputs[2] > 0;
      this.controls.reverse = outputs[3] > 0;
    } else if (this.controlType === "KEYS" && this.sensor) {
      this.sensor.update(this, roadBorders, traffic);
    }

    this.move();
    this.polygon = createCarPolygon(this.x, this.y, this.width, this.height, this.angle);

    if (this.controlType !== "DUMMY") {
      this.updateMetrics(traffic);
      this.assessDamage(roadBorders, traffic, maxStallTicks);
    }
  }

  private move(): void {
    if (this.controls.forward) {
      this.speed += this.acceleration;
    }
    if (this.controls.reverse) {
      this.speed -= this.acceleration;
    }

    if (this.speed > this.maxSpeed) {
      this.speed = this.maxSpeed;
    }
    if (this.speed < -this.maxSpeed / 2) {
      this.speed = -this.maxSpeed / 2;
    }

    if (this.speed > 0) {
      this.speed -= this.friction;
    } else if (this.speed < 0) {
      this.speed += this.friction;
    }
    if (Math.abs(this.speed) < this.friction) {
      this.speed = 0;
    }

    if (this.speed !== 0) {
      const flip = this.speed > 0 ? 1 : -1;
      if (this.controls.left) {
        this.angle += 0.032 * flip;
      }
      if (this.controls.right) {
        this.angle -= 0.032 * flip;
      }
    }

    // Clamp angle so cars cannot spin endlessly in circles.
    this.angle = clamp(this.angle, -Math.PI * 0.48, Math.PI * 0.48);

    this.x -= Math.sin(this.angle) * this.speed;
    this.y -= Math.cos(this.angle) * this.speed;
  }

  private updateMetrics(traffic: Car[]): void {
    this.metrics.ticks += 1;
    this.metrics.speedSum += Math.max(0, this.speed);

    if (this.speed < 0) {
      this.metrics.reverseTicks += 1;
    }

    const forwardDistance = Math.max(0, this.startY - this.y);
    if (forwardDistance > this.metrics.distance) {
      this.metrics.distance = forwardDistance;
    }

    // Track meaningful forward progress for stall detection.
    if (this.y < this.bestY - 0.6) {
      this.bestY = this.y;
      this.consecutiveStallTicks = 0;
    } else {
      this.consecutiveStallTicks += 1;
      this.metrics.stallTicks += 1;
    }

    // Steering oscillation tracking.
    const steerDir = (this.controls.left ? -1 : 0) + (this.controls.right ? 1 : 0);
    if (steerDir !== 0 && this.lastSteerDirection !== 0 && steerDir !== this.lastSteerDirection) {
      this.metrics.steeringChanges += 1;
    }
    if (steerDir !== 0) {
      this.lastSteerDirection = steerDir;
    }

    // Overtake & close-tailgating detection.
    for (let i = 0; i < traffic.length; i += 1) {
      const other = traffic[i];
      if (!this.passedTrafficIds.has(other.id) && this.y < other.y - this.height * 0.6) {
        this.passedTrafficIds.add(other.id);
        this.metrics.overtakes += 1;
      }

      const dy = this.y - other.y;
      const dx = Math.abs(this.x - other.x);
      if (dy > this.height * 0.6 && dy < this.height * 2.1 && dx < this.width * 0.95) {
        this.metrics.tailgateTicks += 1;
      }
    }
  }

  private assessDamage(
    roadBorders: Segment[],
    traffic: Car[],
    maxStallTicks: number,
  ): void {
    for (let i = 0; i < roadBorders.length; i += 1) {
      if (polysIntersect(this.polygon, roadBorders[i])) {
        this.damaged = true;
        this.damageReason = "border";
        return;
      }
    }

    for (let i = 0; i < traffic.length; i += 1) {
      const other = traffic[i];
      // Fast AABB broad-phase check before polygon intersection.
      if (Math.abs(other.y - this.y) > this.height * 1.6) {
        continue;
      }
      if (polysIntersect(this.polygon, other.polygon)) {
        this.damaged = true;
        this.damageReason = "traffic";
        return;
      }
    }

    if (this.controlType === "AI" && this.consecutiveStallTicks >= maxStallTicks) {
      this.damaged = true;
      this.damageReason = "stall";
    }
  }
}
