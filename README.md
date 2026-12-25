# Smart Human Presence Digital Twin: portfolio demo

An interactive demo of a school team project: a digital twin that shows where
people are in a room, using cameras that never learn anyone's name.

**This copy is a simulation.** There is no backend and no camera: the Express +
Socket.IO backend and the camera tracker are replaced by a fake backend that runs
in your browser (`app/demo/`). Simulated people walk around the floor plan, and
you can go through the real check-in flow:

1. Press **I'm at the door** (the door camera sees one person), then log in.
2. Your person walks to the marked check-in spot and stands still for 3 seconds.
3. The room camera links your name to that person; the map now shows you by name.
4. Press **I don't want to be filmed**: every camera turns off and everyone
   becomes anonymous. **Reset session** turns them back on.

Nothing you type leaves the browser.

## Run

```bash
npm ci
npm run dev:demo     # http://localhost:3000
npm run build:demo   # static site in out/
```

`NEXT_PUBLIC_DEMO=1` is the demo switch. Without it the app connects to a real
backend as in the original project.

## How the fake backend works

- `app/demo/fake-backend.ts`: looks like a socket.io socket to the pages and
  follows the backend's rules (`server.js`, `state.js`, `privacy.js`); one
  private copy per browser tab.
- `app/demo/spot.ts`: the check-in spot logic, ported from the backend's `spot.js`.
- `app/demo/walkers.ts`: the simulated people, ported from the sensor's `fake_sensor.py`.
- `app/backend-fetch.ts`: answers `/api/map`, `/api/privacy` and `/api/privacy/decline`.

## Deploy

- **GitHub Pages**: `.github/workflows/pages.yml` builds and publishes on every
  push to `main` (set Settings → Pages → Source to "GitHub Actions").
- **Vercel**: import the repo and set the build command to `npm run build:demo`
  and the output directory to `out`.

Embed it in a portfolio:

```html
<iframe src="https://<demo-url>/" loading="lazy" title="Smart Presence demo"
        style="width:100%;height:900px;border:0"></iframe>
```
