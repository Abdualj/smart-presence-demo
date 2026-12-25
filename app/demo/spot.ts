// Check-in spot: a TypeScript port of the backend's server/spot.js.
//
// After logging in at the door, the user walks to a marked spot and stands
// still. The login is linked to the one person who has stood still on the spot
// (in_checkin_zone) for STILL_MS. Only one login waits at a time.

export const STILL_MS = 3000;
// How far (map units) someone may sway and still count as standing still
const STILL_DISTANCE = 40;
export const SPOT_TIMEOUT_MS = 30000;
const HISTORY_MS = STILL_MS + 2000;

export const SPOT_MESSAGES = {
  walk: "Walk to the marked spot and stand still.",
  hold: "Stand still...",
  alone: "Stand on the marked spot alone.",
  spot_timeout: "Nobody stood still on the marked spot in time. Try again.",
  spot_busy: "Someone else is checking in right now. Wait a moment and try again.",
};

type TrackedPerson = { person_id: number; x: number; y: number; in_checkin_zone: boolean };
type Sample = { t: number; x: number; y: number; inZone: boolean; personId: number };

export type SpotResult =
  | { socketId: string; type: "bound"; personId: number }
  | { socketId: string; type: "timeout" }
  | {
      socketId: string;
      type: "progress";
      step: "walk" | "hold" | "alone";
      secondsLeft: number;
      changed: boolean;
    };

export function createSpotCheckin() {
  const waiting = new Map<string, { deadline: number; lastStep: string }>();
  const history = new Map<string, Sample[]>();

  function record(people: TrackedPerson[], now: number) {
    const seen = new Set<string>();
    for (const p of people) {
      const key = String(p.person_id);
      seen.add(key);
      const list = history.get(key) ?? [];
      list.push({ t: now, x: p.x, y: p.y, inZone: p.in_checkin_zone, personId: p.person_id });
      while (list.length && now - list[0].t > HISTORY_MS) list.shift();
      history.set(key, list);
    }
    for (const key of history.keys()) if (!seen.has(key)) history.delete(key);
  }

  function stillFor(list: Sample[]) {
    const latest = list[list.length - 1];
    if (!latest || !latest.inZone) return 0;
    let earliest = latest;
    for (let i = list.length - 2; i >= 0; i--) {
      const s = list[i];
      if (!s.inZone || Math.hypot(s.x - latest.x, s.y - latest.y) > STILL_DISTANCE) break;
      earliest = s;
    }
    return latest.t - earliest.t;
  }

  function isBusy() {
    return waiting.size > 0;
  }

  function start(socketId: string, now: number) {
    if (waiting.size > 0 && !waiting.has(socketId)) return false;
    waiting.set(socketId, { deadline: now + SPOT_TIMEOUT_MS, lastStep: "walk:0" });
    return true;
  }

  function cancel(socketId: string) {
    waiting.delete(socketId);
  }

  function evaluate(now: number, isBound: (personId: number) => boolean): SpotResult[] {
    const results: SpotResult[] = [];
    const onSpot: { personId: number; still: number }[] = [];
    for (const list of history.values()) {
      const latest = list[list.length - 1];
      if (latest.inZone && !isBound(latest.personId)) {
        onSpot.push({ personId: latest.personId, still: stillFor(list) });
      }
    }
    const ready = onSpot.filter((p) => p.still >= STILL_MS);

    for (const [socketId, entry] of waiting) {
      if (now >= entry.deadline) {
        waiting.delete(socketId);
        results.push({ socketId, type: "timeout" });
        continue;
      }
      if (ready.length === 1 && onSpot.length === 1) {
        waiting.delete(socketId);
        results.push({ socketId, type: "bound", personId: ready[0].personId });
        continue;
      }
      let step: "walk" | "hold" | "alone";
      let secondsLeft = 0;
      if (onSpot.length > 1) step = "alone";
      else if (onSpot.length === 1) {
        step = "hold";
        secondsLeft = Math.max(1, Math.ceil((STILL_MS - onSpot[0].still) / 1000));
      } else step = "walk";
      const key = `${step}:${secondsLeft}`;
      results.push({ socketId, type: "progress", step, secondsLeft, changed: key !== entry.lastStep });
      entry.lastStep = key;
    }
    return results;
  }

  return { record, start, cancel, isBusy, evaluate };
}
