export type UserLocation = {
  x: number;
  y: number;
};

// Person seen by the cameras (merged across cameras by the sensor)
export type PersonId = number;

export type CurrentUser = {
  username: string;
  avatarColor: string;
  location: UserLocation;
  // Camera person bound at check-in; null once the camera loses them (= Anonymous)
  personId?: PersonId | null;
  // Logged in at the door, still has to stand still on the check-in spot
  checkinPending?: boolean;
};

// Check-in spot: how the stand-still step is going
export type CheckinProgress = {
  step: "walk" | "hold" | "alone";
  secondsLeft: number;
  message: string;
};

export type MovementEvent = {
  x: number;
  y: number;
  confidence: number;
};

export type SensorUpdate = {
  timestamp: string;
  zone_id: string;
  occupancy_count: number;
  movement_events: MovementEvent[];
  confidence: number;
};

export type AnonymousPresence = SensorUpdate;

// Person from the camera (tracks:update `people`), as broadcast in state:update
export type Person = {
  person_id: PersonId;
  x: number;
  y: number;
  in_checkin_zone: boolean;
  // null = not checked in, shown as "Anonymous"
  user: { username: string; avatarColor: string } | null;
};

// Kill switch. camerasOn is what the cameras report with camera:status.
export type PrivacyStatus = {
  filmingAllowed: boolean;
  activeDeclines: number;
  cameraCount: number;
  camerasOn: number;
};

export type BackendState = {
  loggedInUsers: CurrentUser[];
  anonymousPresences: AnonymousPresence[];
  people?: Person[];
  checkinRequired?: boolean;
  privacy?: PrivacyStatus;
};

export type CheckinError = {
  message: string;
  reason?:
    | "filming_off"
    | "no_camera"
    | "timeout"
    | "invalid_reply"
    | "empty"
    | "several"
    | "person_taken"
    | "not_logged_in"
    | "spot_timeout"
    | "spot_busy";
};

export type BackendMap = {
  name: string;
  width: number;
  height: number;
  zones: Array<{
    id: string;
    label: string;
    polygon: [number, number][];
  }>;
};
