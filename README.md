This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Check-in login

Users stand alone in the marked check-in zone and log in. The backend links
the login to the one person the camera sees in the zone (see the backend's
`docs/api-spec.md`, section "Check-in").

- `/` login page. Shows the backend's message if check-in fails, e.g.
  "Step into the check-in zone alone".
- `/qr` a QR code for a screen next to the check-in zone that opens the
  login page. See "Phones" below.
- `/map` draws the people the camera sees: checked-in people by name, everyone
  else as "Anonymous". If the camera loses a user they see a "Check in again" button.

Socket.IO events used: `login`, `login:success`, `login:error`, `checkin`,
`checkin:success`, `checkin:error`, `checkin:lost`, `state:update`
(`people`, `checkinRequired`).

To test without a camera, run the backend and its mock camera
(`npm run mock-camera` in the backend's `server/` folder).

## Phones (QR code, no hosting)

The app is never published: it runs on this computer, and phones on the
**same Wi-Fi** open it through the computer's network address.

1. Run the backend (port 3001) and `npm run dev` here.
2. Open `http://localhost:3000/qr` on this computer (e.g. on a screen next to
   the check-in zone). The QR code automatically use this computer's network
   address (from `/api/lan-address`), e.g. `http://192.168.1.20:3000`.
3. Phones scan the code, log in and see the map.

This works without configuration because:
- `next.config.ts` allows this computer's network addresses in
  `allowedDevOrigins` (Next.js blocks its scripts for other addresses).
  Restart `npm run dev` if the computer moves to another network.
- The app reaches the backend on the same host it was opened from, port 3001
  (`app/backend-url.ts`). `NEXT_PUBLIC_BACKEND_URL` and `NEXT_PUBLIC_APP_URL`
  still override this.

If macOS asks whether `node` may accept incoming connections, allow it.

## Camera kill switch

- `/decline` one "I don't want to be filmed" button. No login and no camera
  needed, nothing about the person is sent. It calls the backend's
  `POST /api/privacy/decline` (the same endpoint a physical button would use).
- Every page shows a banner: "Cameras on" or "Cameras off". It reflects what
  the cameras report (`camerasOn` in the backend status: `camera:status`, or a
  camera that keeps sending `tracks:update`),
  not just the backend flag, and says when filming was declined.
  It updates from `state:update` (`privacy`) and also polls
  `GET /api/privacy` every second, so it works without being logged in.

To test without a camera, run the backend's `npm run mock-camera-privacy`.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
