"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type {
  BackendMap,
  BackendState,
  CheckinError,
  CheckinProgress,
  PersonId,
} from "../backend-contracts";
import { backendFetch } from "../backend-fetch";
import { DEMO } from "../demo/config";
import { CHECKIN_SPOT, DOOR } from "../demo/demo-map";
import { useCurrentUser, useSocket } from "../SocketProvider";
import { clearSession } from "../session";
import MapVisualization from "./MapVisualization";
import TemporaryMovementForm from "./TemporaryMovementForm";
import TemporarySensorForm from "./TemporarySensorForm";

export default function MapPage() {
  const router = useRouter();
  const socket = useSocket();
  const { currentUser, setCurrentUser } = useCurrentUser();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [backendState, setBackendState] = useState<BackendState | null>(null);
  const [mapData, setMapData] = useState<BackendMap | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [isLoadingMap, setIsLoadingMap] = useState(true);
  const [socketStatus, setSocketStatus] = useState(
    socket.connected ? "Connected" : "Connecting",
  );
  const [checkinMessage, setCheckinMessage] = useState<string | null>(null);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  // Check-in spot: instructions while the user walks to the spot and stands still
  const [spotProgress, setSpotProgress] = useState<CheckinProgress | null>(() =>
    currentUser?.checkinPending
      ? { step: "walk", secondsLeft: 0, message: "Walk to the marked spot and stand still." }
      : null,
  );
  const currentUsername = currentUser?.username;

  useEffect(() => {
    const controller = new AbortController();

    backendFetch("/api/map", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Map request failed (${response.status})`);
        }

        return (await response.json()) as BackendMap;
      })
      .then((data) => {
        setMapData(data);
        setMapError(null);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        setMapError("Unable to load map data. Check the backend connection.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingMap(false);
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const handleStateUpdate = (nextState: BackendState) => {
      setBackendState(nextState);

      if (!currentUsername) {
        return;
      }

      const normalizedUsername = currentUsername.toLowerCase();
      const matchingUser = nextState.loggedInUsers.find(
        (user) => user.username.toLowerCase() === normalizedUsername,
      );

      if (!matchingUser) {
        return;
      }

      const nextPersonId = matchingUser.personId ?? null;

      setCurrentUser((previousUser) => {
        if (
          !previousUser ||
          previousUser.username.toLowerCase() !== normalizedUsername ||
          (previousUser.location.x === matchingUser.location.x &&
            previousUser.location.y === matchingUser.location.y &&
            (previousUser.personId ?? null) === nextPersonId)
        ) {
          return previousUser;
        }

        return {
          ...previousUser,
          location: matchingUser.location,
          personId: nextPersonId,
        };
      });
    };

    const handleConnect = () => setSocketStatus("Connected");
    const handleDisconnect = () => setSocketStatus("Disconnected");

    const handleCheckinSuccess = ({ personId }: { personId: PersonId }) => {
      setIsCheckingIn(false);
      setCheckinMessage(null);
      setSpotProgress(null);
      setCurrentUser((previousUser) =>
        previousUser ? { ...previousUser, personId } : previousUser,
      );
    };
    const handleCheckinError = (payload: CheckinError) => {
      setIsCheckingIn(false);
      setSpotProgress(null);
      setCheckinMessage(payload.message);
    };
    const handleCheckinLost = (payload: { message: string }) => {
      setCheckinMessage(payload.message);
      setCurrentUser((previousUser) =>
        previousUser ? { ...previousUser, personId: null } : previousUser,
      );
    };

    socket.on("state:update", handleStateUpdate);
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    const handleCheckinProgress = (payload: CheckinProgress) => {
      setCheckinMessage(null);
      setSpotProgress(payload);
    };

    socket.on("checkin:progress", handleCheckinProgress);
    socket.on("checkin:success", handleCheckinSuccess);
    socket.on("checkin:error", handleCheckinError);
    socket.on("checkin:lost", handleCheckinLost);

    return () => {
      socket.off("state:update", handleStateUpdate);
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("checkin:progress", handleCheckinProgress);
      socket.off("checkin:success", handleCheckinSuccess);
      socket.off("checkin:error", handleCheckinError);
      socket.off("checkin:lost", handleCheckinLost);
    };
  }, [currentUsername, setCurrentUser, socket]);

  const handleCheckin = () => {
    setIsCheckingIn(true);
    setCheckinMessage(null);
    socket.emit("checkin");
  };

  const handleLogout = () => {
    setIsLoggingOut(true);
    clearSession();

    if (socket.connected) {
      socket.emit("logout");
    }

    setCurrentUser(null);
    socket.disconnect();
    router.replace("/");
  };

  if (isLoggingOut) {
    return null;
  }

  if (!currentUser) {
    return (
      <main className="min-h-screen p-6 flex items-center justify-center">
        <div className="max-w-md w-full rounded-(--rounded-corners) border border-red-200 bg-red-50 p-6 text-center">
          <h1 className="text-2xl font-semibold text-red-700">Access denied</h1>
          <p className="mt-2 text-red-600">
            You must log in before opening the map.
          </p>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="mt-4 bg-blue-500 text-white p-2 rounded-(--rounded-corners) hover:bg-blue-600 transition-colors cursor-pointer"
          >
            Go to login
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-6">
      <div className="max-w-4xl mx-auto flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Map</h1>
            <p className="text-sm text-gray-500" role="status">
              Backend: {DEMO ? "simulated in your browser" : socketStatus}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="bg-blue-500 text-white p-2 rounded-(--rounded-corners) hover:bg-blue-600 transition-colors cursor-pointer"
          >
            Log out
          </button>
        </div>

        <section className="rounded-(--rounded-corners) border border-gray-300 bg-white p-4">
          <h2 className="mb-3 text-lg font-medium">
            {mapData?.name ?? "Floor plan"}
          </h2>
          {mapError ? (
            <p className="text-sm text-red-600" role="alert">
              {mapError}
            </p>
          ) : isLoadingMap ? (
            <p className="text-sm text-gray-500" role="status">
              Loading map data...
            </p>
          ) : mapData ? (
            <MapVisualization
              map={mapData}
              // With check-in on, people are drawn from the camera only:
              // an unbound user has no position and appears as "Anonymous"
              users={
                backendState?.checkinRequired
                  ? []
                  : (backendState?.loggedInUsers ?? [currentUser])
              }
              presences={backendState?.anonymousPresences}
              people={backendState?.people}
              checkinSpot={DEMO ? CHECKIN_SPOT : undefined}
              door={DEMO ? DOOR : undefined}
            />
          ) : null}
        </section>

        <section className="rounded-(--rounded-corners) border border-gray-300 p-4">
          <h2 className="text-lg font-medium">Current user</h2>
          <p>{currentUser.username}</p>
          <p className="text-sm text-gray-500">
            Color: {currentUser.avatarColor}
          </p>
          <p className="text-sm text-gray-500">
            Position: {currentUser.location.x}, {currentUser.location.y}
          </p>
          {backendState?.checkinRequired !== false ? (
            <div className="mt-3" aria-live="polite">
              {currentUser.personId != null ? (
                <p className="text-sm text-green-700">
                  Checked in: the camera follows you as person{" "}
                  {currentUser.personId}.
                </p>
              ) : spotProgress ? (
                <div
                  className="rounded-(--rounded-corners) border-2 border-blue-500 bg-blue-50 p-4 text-center"
                  role="status"
                >
                  <p className="text-lg font-semibold text-blue-900">
                    {spotProgress.message}
                  </p>
                  {spotProgress.step === "hold" ? (
                    <p className="mt-1 text-4xl font-bold text-blue-700">
                      {spotProgress.secondsLeft}
                    </p>
                  ) : null}
                </div>
              ) : (
                <>
                  <p className="text-sm text-amber-700">
                    Not checked in: you appear on the map as Anonymous.
                  </p>
                  <button
                    type="button"
                    onClick={handleCheckin}
                    disabled={isCheckingIn}
                    className="mt-2 bg-blue-500 text-white p-2 rounded-(--rounded-corners) hover:bg-blue-600 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isCheckingIn ? "Checking in..." : "Check in again"}
                  </button>
                </>
              )}
              {checkinMessage ? (
                <p className="mt-2 text-sm text-red-600" role="status">
                  {checkinMessage}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* Developer tools for the real backend; not part of the demo */}
        {DEMO ? null : (
          <>
            <TemporaryMovementForm />
            <TemporarySensorForm />
          </>
        )}

        <section
          className="rounded-(--rounded-corners) border border-gray-300 p-4"
          aria-live="polite"
        >
          <h2 className="text-lg font-medium">Live backend state</h2>
          {backendState ? (
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="font-medium">Logged-in users</h3>
                {backendState.loggedInUsers.length ? (
                  <ul className="mt-2 space-y-2">
                    {backendState.loggedInUsers.map((user) => (
                      <li key={user.username} className="text-sm">
                        <span className="font-medium">{user.username}</span>
                        {" | "}
                        {user.location.x}, {user.location.y}
                        {" | "}
                        {user.avatarColor}
                        {backendState.checkinRequired
                          ? user.personId != null
                            ? ` | person ${user.personId}`
                            : " | not checked in"
                          : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-gray-500">
                    No logged-in users
                  </p>
                )}
              </div>
              <div>
                <h3 className="font-medium">Anonymous presences</h3>
                {backendState.anonymousPresences.length ? (
                  <ul className="mt-2 space-y-2">
                    {backendState.anonymousPresences.map((presence) => (
                      <li key={presence.zone_id} className="text-sm">
                        <span className="font-medium">{presence.zone_id}</span>
                        {" | "}
                        {presence.occupancy_count} present
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-gray-500">
                    No sensor presence data
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-gray-500" role="status">
              Waiting for the first state update...
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
