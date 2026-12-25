// Fake people: a TypeScript port of the sensor's fake_sensor.py (Walker class).
// Each walker wanders inside a zone and sometimes switches zone.
import type { BackendMap } from "../backend-contracts";

type Point = [number, number];
type Zone = BackendMap["zones"][number];

// Step length relative to the zone size, per second (fake_sensor.py: STEP)
const STEP = 0.05;

export function pointInPolygon(x: number, y: number, polygon: Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function bounds(polygon: Point[]) {
  const xs = polygon.map(([x]) => x);
  const ys = polygon.map(([, y]) => y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

// Pick points in the zone's bounding box until one lands inside the polygon
// (and outside `avoid`, so wanderers don't park on the check-in spot)
export function randomPointIn(zone: Zone, avoid?: Point[]): Point {
  const { minX, maxX, minY, maxY } = bounds(zone.polygon);
  for (let i = 0; i < 100; i++) {
    const x = minX + Math.random() * (maxX - minX);
    const y = minY + Math.random() * (maxY - minY);
    if (!pointInPolygon(x, y, zone.polygon)) continue;
    if (avoid && pointInPolygon(x, y, avoid)) continue;
    return [x, y];
  }
  return [(minX + maxX) / 2, (minY + maxY) / 2];
}

const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];

export class Walker {
  x: number;
  y: number;
  private zone: Zone;
  private target: Point;
  // A fixed point to walk to and stand still on (the visitor heading for the spot)
  private hold: Point | null = null;

  constructor(
    private zones: Zone[],
    private avoid?: Point[],
    start?: { x: number; y: number },
  ) {
    this.zone = pick(zones);
    [this.x, this.y] = start ? [start.x, start.y] : randomPointIn(this.zone, avoid);
    this.target = randomPointIn(this.zone, avoid);
  }

  // Walk to this point and stand there until wander() is called
  goTo(point: Point) {
    this.hold = point;
  }

  wander() {
    this.hold = null;
    this.target = randomPointIn(this.zone, this.avoid);
  }

  get isHolding() {
    return this.hold !== null;
  }

  // dt: seconds since the last step. Returns the new position and a confidence.
  step(dt: number) {
    if (!this.hold && Math.random() < 0.05 * dt) {
      this.zone = pick(this.zones);
      this.target = randomPointIn(this.zone, this.avoid);
    }

    const { minX, maxX, minY, maxY } = bounds(this.zone.polygon);
    const speed = STEP * Math.max(maxX - minX, maxY - minY) * dt * (this.hold ? 2 : 1);
    const [tx, ty] = this.hold ?? this.target;
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= speed) {
      if (this.hold) {
        // Standing still: sway a little, well under the backend's STILL_DISTANCE
        this.x = tx + (Math.random() - 0.5) * 4;
        this.y = ty + (Math.random() - 0.5) * 4;
      } else {
        [this.x, this.y] = this.target;
        this.target = randomPointIn(this.zone, this.avoid);
      }
    } else {
      this.x += (dx / dist) * speed;
      this.y += (dy / dist) * speed;
    }

    return {
      x: Math.round(this.x * 100) / 100,
      y: Math.round(this.y * 100) / 100,
      confidence: Math.round((0.6 + Math.random() * 0.35) * 1000) / 1000,
    };
  }
}
