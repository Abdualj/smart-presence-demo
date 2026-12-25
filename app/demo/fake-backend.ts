// Fake backend for the portfolio demo (NEXT_PUBLIC_DEMO=1). It runs in the
// browser, in place of the Express + Socket.IO server and the cameras, so the
// pages work unchanged. The rules are copied from the backend's server.js,
// state.js and spot.js; the payloads match backend-contracts.ts.
//
// Every visitor gets their own private copy (one per browser tab): nothing is
// sent anywhere, and nobody else sees your login.
//
// Socket events the pages send:     login, checkin, logout, session:resume, user:move
//                                   (+ demo:at-door from the demo login page)
// Socket events sent to the pages:  connect, disconnect, state:update,
//                                   login:success, login:error, checkin:progress,
//                                   checkin:success, checkin:error, checkin:lost,
//                                   session:resumed, session:expired
// HTTP (see backend-fetch.ts):      GET /api/map, GET /api/privacy,
//                                   POST /api/privacy/decline, POST /api/privacy/reset
import type {
  CurrentUser,
  Person,
  PrivacyStatus,
  SensorUpdate,
} from "../backend-contracts";
import { CHECKIN_SPOT, DEMO_MAP, DOOR } from "./demo-map";
import { createSpotCheckin, SPOT_MESSAGES } from "./spot";
import { pointInPolygon, Walker } from "./walkers";

const TICK_MS = 500;
// How long the simulated door camera takes to answer checkin:query
const DOOR_CHECK_MS = 700;
// How long the simulated cameras take to report "off" after a decline
const CAMERA_OFF_DELAY_MS = 1500;
const CAMERA_COUNT = 2;
const ANONYMOUS_WALKERS = 3;
// Someone already checked in, so the map shows a name from the start
const RESIDENT = { username: "Aino", avatarColor: "#db2777" };

const MESSAGES = {
  filming_off:
    "Cameras are off because someone declined being filmed, so check-in is not available.",
  door: "Stand alone in front of the door camera",
  person_taken:
    "Someone who is already checked in is standing in the check-in zone. Step into the check-in zone alone",
};
const LOST_MESSAGE =
  "The camera lost track of you, so you now appear as Anonymous. Step into the check-in zone alone and check in again.";

const SPOT_CENTER: [number, number] = [
  CHECKIN_SPOT.reduce((sum, [x]) => sum + x, 0) / CHECKIN_SPOT.length,
  CHECKIN_SPOT.reduce((sum, [, y]) => sum + y, 0) / CHECKIN_SPOT.length,
];

type Handler = ((...args: never[]) => void) & { original?: Handler };
type Tracked = { person_id: number; x: number; y: number; in_checkin_zone: boolean };

const randomId = () => Math.random().toString(36).slice(2, 10);

// Looks like a socket.io-client Socket to the pages: on/once/off/emit/connect/disconnect
export class FakeSocket {
  readonly id = `demo-${randomId()}`;
  connected = false;
  private handlers = new Map<string, Set<Handler>>();

  constructor(private backend: FakeBackend) {}

  on(event: string, handler: Handler) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(handler);
    return this;
  }

  once(event: string, handler: Handler) {
    const wrapper: Handler = (...args) => {
      this.off(event, wrapper);
      handler(...args);
    };
    wrapper.original = handler;
    return this.on(event, wrapper);
  }

  off(event?: string, handler?: Handler) {
    if (!event) this.handlers.clear();
    else if (!handler) this.handlers.delete(event);
    else {
      const set = this.handlers.get(event);
      for (const h of set ?? []) if (h === handler || h.original === handler) set!.delete(h);
    }
    return this;
  }

  emit(event: string, payload?: unknown) {
    if (!this.connected) return this;
    // Async, like a network round trip
    window.setTimeout(() => this.backend.receive(this, event, payload), 0);
    return this;
  }

  connect() {
    if (this.connected) return this;
    this.connected = true;
    window.setTimeout(() => this.fire("connect"), 0);
    return this;
  }

  disconnect() {
    if (!this.connected) return this;
    this.connected = false;
    window.setTimeout(() => this.fire("disconnect", "io client disconnect"), 0);
    return this;
  }

  // From the backend to the page
  deliver(event: string, payload?: unknown) {
    if (!this.connected) return;
    window.setTimeout(() => this.fire(event, payload), 0);
  }

  private fire(event: string, ...args: unknown[]) {
    for (const handler of [...(this.handlers.get(event) ?? [])]) {
      (handler as (...a: unknown[]) => void)(...args);
    }
  }
}

export class FakeBackend {
  private client: FakeSocket | null = null;
  private timer: number | null = null;

  // state.js
  private users = new Map<string, CurrentUser & { personId: number | null }>();
  private sessions = new Map<string, string>(); // sessionId -> socketId
  private people: Tracked[] = [];
  private presences: SensorUpdate[] = [];

  // privacy.js
  private declines = 0;
  private declinedAt = 0;

  // The simulated room: walkers stand in for the cameras' tracks
  private walkers = new Map<number, Walker>();
  private nextPersonId = 1;
  private residentPersonId: number;
  private visitorPersonId: number | null = null;
  private atDoor = false;
  private checkinInProgress = false;
  private spot = createSpotCheckin();

  constructor() {
    for (let i = 0; i < ANONYMOUS_WALKERS; i++) this.addWalker(new Walker(DEMO_MAP.zones, CHECKIN_SPOT));
    this.residentPersonId = this.addWalker(new Walker(DEMO_MAP.zones, CHECKIN_SPOT));
    this.users.set("resident", {
      ...RESIDENT,
      location: { x: 0, y: 0 },
      personId: this.residentPersonId,
    });
  }

  createSocket() {
    const socket = new FakeSocket(this);
    this.client = socket;
    // Nothing runs during the static build, only in the browser
    if (typeof window !== "undefined") {
      socket.connect();
      if (this.timer === null) {
        this.timer = window.setInterval(() => this.tick(TICK_MS / 1000), TICK_MS);
      }
    }
    return socket;
  }

  // ---- HTTP -------------------------------------------------------------

  handleHttp(path: string, method: string): { status: number; body: unknown } {
    if (path === "/api/map" && method === "GET") return { status: 200, body: structuredClone(DEMO_MAP) };
    if (path === "/api/privacy" && method === "GET") return { status: 200, body: this.privacyStatus() };
    if (path === "/api/privacy/decline" && method === "POST") {
      this.declineFilming();
      return { status: 200, body: this.privacyStatus() };
    }
    // Admin reset (the real one needs ADMIN_TOKEN); the demo banner offers it to everyone
    if (path === "/api/privacy/reset" && method === "POST") {
      this.resetPrivacy();
      return { status: 200, body: this.privacyStatus() };
    }
    return { status: 404, body: { message: "Not found" } };
  }

  // ---- Socket events from the page ---------------------------------------

  receive(socket: FakeSocket, event: string, payload: unknown) {
    if (socket !== this.client) return; // an old socket (React dev mode makes two)
    switch (event) {
      case "login":
        void this.onLogin(socket, payload);
        break;
      case "checkin":
        this.onCheckin(socket);
        break;
      case "logout":
        this.onLogout(socket);
        break;
      case "session:resume":
        this.onSessionResume(socket, payload);
        break;
      case "user:move":
        this.onUserMove(socket, payload);
        break;
      case "demo:at-door":
        // The visitor pressed "I'm at the door": the door camera now sees one person
        this.atDoor = true;
        break;
    }
  }

  private async onLogin(socket: FakeSocket, payload: unknown) {
    const { username, avatarColor } = (payload ?? {}) as { username?: unknown; avatarColor?: unknown };
    if (
      typeof username !== "string" ||
      !username.trim() ||
      username.length > 50 ||
      typeof avatarColor !== "string"
    ) {
      socket.deliver("login:error", { message: "Invalid login payload" });
      return;
    }
    if (this.isUsernameTaken(username)) {
      socket.deliver("login:error", { message: "Username already taken" });
      return;
    }
    if (this.checkinInProgress) return;
    if (!this.isFilmingAllowed()) {
      socket.deliver("login:error", { message: MESSAGES.filming_off, reason: "filming_off" });
      return;
    }
    if (this.spot.isBusy()) {
      socket.deliver("login:error", { message: SPOT_MESSAGES.spot_busy, reason: "spot_busy" });
      return;
    }

    // checkin:query to the (simulated) door camera
    this.checkinInProgress = true;
    await new Promise((resolve) => window.setTimeout(resolve, DOOR_CHECK_MS));
    this.checkinInProgress = false;
    if (!socket.connected) return;

    if (!this.atDoor) {
      socket.deliver("login:error", { message: MESSAGES.door, reason: "empty" });
      return;
    }
    if (this.isUsernameTaken(username)) {
      socket.deliver("login:error", { message: "Username already taken" });
      return;
    }
    if (!this.spot.start(socket.id, Date.now())) {
      socket.deliver("login:error", { message: SPOT_MESSAGES.spot_busy, reason: "spot_busy" });
      return;
    }

    const user = { username, avatarColor, location: { x: 0, y: 0 }, personId: null };
    this.users.set(socket.id, user);
    const sessionId = randomId() + randomId();
    this.sessions.set(sessionId, socket.id);
    socket.deliver("login:success", { ...user, sessionId, checkinPending: true });
    socket.deliver("checkin:progress", { step: "walk", secondsLeft: 0, message: SPOT_MESSAGES.walk });

    // They leave the door and walk to the check-in spot
    this.atDoor = false;
    this.sendVisitorToSpot();
    this.broadcastState();
  }

  // A logged-in user who was lost by the camera checks in again without logging out
  private onCheckin(socket: FakeSocket) {
    if (!this.users.has(socket.id)) {
      socket.deliver("checkin:error", { message: "Log in first", reason: "not_logged_in" });
      return;
    }
    if (this.checkinInProgress) return;
    if (!this.isFilmingAllowed()) {
      socket.deliver("checkin:error", { message: MESSAGES.filming_off, reason: "filming_off" });
      return;
    }
    if (!this.spot.start(socket.id, Date.now())) {
      socket.deliver("checkin:error", { message: SPOT_MESSAGES.spot_busy, reason: "spot_busy" });
      return;
    }
    socket.deliver("checkin:progress", { step: "walk", secondsLeft: 0, message: SPOT_MESSAGES.walk });
    this.sendVisitorToSpot();
  }

  private onLogout(socket: FakeSocket) {
    this.spot.cancel(socket.id);
    this.users.delete(socket.id);
    for (const [sessionId, owner] of this.sessions) {
      if (owner === socket.id) this.sessions.delete(sessionId);
    }
    // The visitor leaves the room
    if (this.visitorPersonId !== null) this.walkers.delete(this.visitorPersonId);
    this.visitorPersonId = null;
    this.atDoor = false;
    this.broadcastState();
  }

  private onSessionResume(socket: FakeSocket, payload: unknown) {
    const sessionId = (payload as { sessionId?: unknown } | null)?.sessionId;
    if (typeof sessionId !== "string" || !sessionId || sessionId.length > 100) {
      socket.deliver("session:expired");
      return;
    }
    if (this.users.has(socket.id)) return;
    const previous = this.sessions.get(sessionId);
    const user = previous !== undefined ? this.users.get(previous) : undefined;
    // A page reload starts a new demo, so old sessions are always gone
    if (previous === undefined || !user) {
      this.sessions.delete(sessionId);
      socket.deliver("session:expired");
      return;
    }
    this.users.delete(previous);
    this.users.set(socket.id, user);
    this.sessions.set(sessionId, socket.id);
    socket.deliver("session:resumed", user);
    this.broadcastState();
  }

  private onUserMove(socket: FakeSocket, location: unknown) {
    const { x, y } = (location ?? {}) as { x?: unknown; y?: unknown };
    if (typeof x !== "number" || typeof y !== "number") return;
    const user = this.users.get(socket.id);
    // A checked-in user's position comes from the camera, not from the client
    if (!user || user.personId !== null) return;
    user.location = { x, y };
    this.broadcastState();
  }

  // ---- The simulated room ------------------------------------------------

  private addWalker(walker: Walker) {
    const id = this.nextPersonId++;
    this.walkers.set(id, walker);
    return id;
  }

  private sendVisitorToSpot() {
    if (this.visitorPersonId === null || !this.walkers.has(this.visitorPersonId)) {
      this.visitorPersonId = this.addWalker(new Walker(DEMO_MAP.zones, CHECKIN_SPOT, DOOR));
    }
    this.walkers.get(this.visitorPersonId)!.goTo(SPOT_CENTER);
  }

  private releaseVisitor(afterMs: number) {
    const id = this.visitorPersonId;
    window.setTimeout(() => {
      if (id !== null && id === this.visitorPersonId && !this.spot.isBusy()) {
        this.walkers.get(id)?.wander();
      }
    }, afterMs);
  }

  // Every TICK_MS: the walkers move, the "cameras" report them (tracks:update
  // and sensor:update) and the state goes out (the backend's broadcast)
  private tick(dt: number) {
    const people: Tracked[] = [];
    for (const [id, walker] of this.walkers) {
      const { x, y } = walker.step(dt);
      people.push({ person_id: id, x, y, in_checkin_zone: pointInPolygon(x, y, CHECKIN_SPOT) });
    }

    if (this.isFilmingAllowed()) {
      // tracks:update
      this.people = people;
      this.spot.record(people, Date.now());
      // sensor:update, one per zone (payload.py build_updates)
      this.presences = this.buildSensorUpdates(people);
    }
    this.runSpotCheckins();
    this.broadcastState();
  }

  private buildSensorUpdates(people: Tracked[]): SensorUpdate[] {
    const timestamp = new Date().toISOString();
    return DEMO_MAP.zones.map((zone) => {
      const inside = people.filter((p) => pointInPolygon(p.x, p.y, zone.polygon));
      const events = inside.map((p) => ({
        x: p.x,
        y: p.y,
        confidence: Math.round((0.6 + Math.random() * 0.35) * 1000) / 1000,
      }));
      return {
        timestamp,
        zone_id: zone.id,
        occupancy_count: inside.length,
        movement_events: events,
        confidence: events.length
          ? Math.round((events.reduce((sum, e) => sum + e.confidence, 0) / events.length) * 1000) / 1000
          : 1,
      };
    });
  }

  // server.js runSpotCheckins
  private runSpotCheckins() {
    const socket = this.client;
    const results = this.spot.evaluate(Date.now(), (personId) => this.findUserByPerson(personId) !== null);
    for (const r of results) {
      if (!socket || r.socketId !== socket.id) continue;
      if (r.type === "bound") {
        const bound = this.bindPerson(r.socketId, r.personId);
        if (bound.ok) {
          socket.deliver("checkin:success", { personId: r.personId });
          this.releaseVisitor(2000);
        } else {
          socket.deliver("checkin:error", { message: MESSAGES.person_taken, reason: bound.reason });
          this.releaseVisitor(0);
        }
      } else if (r.type === "timeout") {
        socket.deliver("checkin:error", { message: SPOT_MESSAGES.spot_timeout, reason: "spot_timeout" });
        this.releaseVisitor(0);
      } else if (r.changed) {
        socket.deliver("checkin:progress", {
          step: r.step,
          secondsLeft: r.secondsLeft,
          message: r.step === "hold" ? `Stand still... ${r.secondsLeft}` : SPOT_MESSAGES[r.step],
        });
      }
    }
  }

  // ---- state.js ---------------------------------------------------------

  private isUsernameTaken(username: string) {
    const lower = username.toLowerCase();
    for (const user of this.users.values()) if (user.username.toLowerCase() === lower) return true;
    return false;
  }

  private findUserByPerson(personId: number) {
    for (const [socketId, user] of this.users) if (user.personId === personId) return socketId;
    return null;
  }

  private bindPerson(socketId: string, personId: number): { ok: true } | { ok: false; reason: "not_logged_in" | "person_taken" } {
    const user = this.users.get(socketId);
    if (!user) return { ok: false, reason: "not_logged_in" };
    const owner = this.findUserByPerson(personId);
    if (owner !== null && owner !== socketId) return { ok: false, reason: "person_taken" };
    user.personId = personId;
    return { ok: true };
  }

  // Filming stopped: person ids mean nothing any more. Returns the unbound socket ids.
  private clearPeople() {
    this.people = [];
    this.presences = [];
    const unbound: string[] = [];
    for (const [socketId, user] of this.users) {
      if (user.personId !== null) {
        user.personId = null;
        unbound.push(socketId);
      }
    }
    return unbound;
  }

  private getState() {
    const byId = new Map(this.people.map((p) => [p.person_id, p]));
    const loggedInUsers = Array.from(this.users.values(), (user) => {
      const person = user.personId !== null ? byId.get(user.personId) : undefined;
      return person ? { ...user, location: { x: person.x, y: person.y } } : { ...user };
    });
    const people: Person[] = this.people.map((person) => {
      const socketId = this.findUserByPerson(person.person_id);
      const user = socketId !== null ? this.users.get(socketId) : undefined;
      return { ...person, user: user ? { username: user.username, avatarColor: user.avatarColor } : null };
    });
    return { loggedInUsers, anonymousPresences: this.presences, people };
  }

  private broadcastState() {
    this.client?.deliver("state:update", {
      ...this.getState(),
      checkinRequired: true,
      privacy: this.privacyStatus(),
    });
  }

  // ---- privacy.js -------------------------------------------------------

  private isFilmingAllowed() {
    return this.declines === 0;
  }

  private privacyStatus(): PrivacyStatus {
    // After a decline the cameras take a moment to confirm they are off
    const camerasOn =
      this.isFilmingAllowed() || Date.now() - this.declinedAt < CAMERA_OFF_DELAY_MS ? CAMERA_COUNT : 0;
    return {
      filmingAllowed: this.isFilmingAllowed(),
      activeDeclines: this.declines,
      cameraCount: CAMERA_COUNT,
      camerasOn,
    };
  }

  private declineFilming() {
    this.declines += 1;
    this.declinedAt = Date.now();
    // No tracking while cameras are off: checked-in users become anonymous
    for (const socketId of this.clearPeople()) {
      if (this.client && socketId === this.client.id) {
        this.client.deliver("checkin:lost", { message: LOST_MESSAGE });
      }
    }
    this.broadcastState();
  }

  resetPrivacy() {
    this.declines = 0;
    this.declinedAt = 0;
    // The resident checks in again; the visitor has to do it themselves
    this.bindPerson("resident", this.residentPersonId);
    this.broadcastState();
  }
}

let backend: FakeBackend | null = null;

// One fake backend per browser tab, shared by the socket and backendFetch()
export function getFakeBackend() {
  backend ??= new FakeBackend();
  return backend;
}
