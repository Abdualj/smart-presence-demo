import type { BackendMap } from "../backend-contracts";

type Point = [number, number];

// Copy of the backend's server/map.json, served by the fake GET /api/map
export const DEMO_MAP: BackendMap = {
  name: "Test Area",
  width: 1000,
  height: 600,
  zones: [
    { id: "zone_1", label: "Back Left", polygon: [[0, 0], [333, 0], [333, 300], [0, 300]] },
    { id: "zone_2", label: "Back Center", polygon: [[333, 0], [667, 0], [667, 300], [333, 300]] },
    { id: "zone_3", label: "Back Right", polygon: [[667, 0], [1000, 0], [1000, 300], [667, 300]] },
    { id: "zone_4", label: "Front Left", polygon: [[0, 300], [333, 300], [333, 600], [0, 600]] },
    { id: "zone_5", label: "Front Center", polygon: [[333, 300], [667, 300], [667, 600], [333, 600]] },
    { id: "zone_6", label: "Front Right", polygon: [[667, 300], [1000, 300], [1000, 600], [667, 600]] },
  ],
};

// The check-in spot, the same default as the sensor's CHECKIN_ZONE in .env.example
export const CHECKIN_SPOT: Point[] = [[30, 470], [130, 470], [130, 570], [30, 570]];

// Where a visitor appears after the (simulated) door camera has seen them
export const DOOR = { x: 230, y: 590 };
