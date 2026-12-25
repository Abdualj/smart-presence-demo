"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { io, type Socket } from "socket.io-client";
import { BACKEND_URL } from "./backend-url";
import { DEMO } from "./demo/config";
import { getFakeBackend } from "./demo/fake-backend";
import type { CurrentUser } from "./backend-contracts";
import { clearSession, loadSession } from "./session";

export type { CurrentUser } from "./backend-contracts";

const SocketContext = createContext<Socket | null>(null);
const UserContext = createContext<{
  currentUser: CurrentUser | null;
  setCurrentUser: Dispatch<SetStateAction<CurrentUser | null>>;
} | null>(null);

export function SocketProvider({ children }: { children: ReactNode }) {
  const [socket] = useState<Socket>(() =>
    DEMO
      ? // Demo: the backend runs in this tab; pages use it like a real socket
        (getFakeBackend().createSocket() as unknown as Socket)
      : io(BACKEND_URL, {
          autoConnect: true,
          reconnection: true,
          reconnectionAttempts: Infinity,
        }),
  );

  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    const onConnect = () => {
      console.log("Socket connected:", socket.id);
      // A new connection after a screen lock or network change: get the login back
      const sessionId = loadSession();
      if (sessionId) socket.emit("session:resume", { sessionId });
    };

    const onSessionResumed = (user: CurrentUser) => {
      console.log("Session resumed for", user.username);
      setCurrentUser(user);
    };

    const onSessionExpired = () => {
      console.log("Session expired; log in again");
      clearSession();
      setCurrentUser(null);
    };

    const onConnectError = (error: Error) => {
      console.error("Socket connect_error:", error.message);
    };

    const onDisconnect = (reason: string) => {
      console.log("Socket disconnected:", reason);
    };

    socket.on("connect", onConnect);
    socket.on("connect_error", onConnectError);
    socket.on("disconnect", onDisconnect);
    socket.on("session:resumed", onSessionResumed);
    socket.on("session:expired", onSessionExpired);

    return () => {
      socket.off("session:resumed", onSessionResumed);
      socket.off("session:expired", onSessionExpired);
      socket.off("connect", onConnect);
      socket.off("connect_error", onConnectError);
      socket.off("disconnect", onDisconnect);
    };
  }, [socket]);

  return (
    <SocketContext.Provider value={socket}>
      <UserContext.Provider value={{ currentUser, setCurrentUser }}>
        {children}
      </UserContext.Provider>
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const socket = useContext(SocketContext);

  if (!socket) {
    throw new Error("useSocket must be used inside a SocketProvider");
  }

  return socket;
}

export function useCurrentUser() {
  const context = useContext(UserContext);

  if (!context) {
    throw new Error("useCurrentUser must be used inside a SocketProvider");
  }

  return context;
}
