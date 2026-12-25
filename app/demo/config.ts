// Portfolio demo switch. NEXT_PUBLIC_DEMO=1 replaces the backend and the cameras
// with a fake backend that runs in the browser (app/demo/fake-backend.ts).
export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";
