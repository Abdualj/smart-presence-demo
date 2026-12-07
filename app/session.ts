// The secret the backend gives at login. Sent back with session:resume after the
// phone reconnects (screen lock, network change), so the user stays logged in and
// keeps their camera binding. sessionStorage: this tab only, gone when it closes.
const SESSION_KEY = "presence-session-id";

export function saveSession(sessionId: string) {
  try {
    window.sessionStorage.setItem(SESSION_KEY, sessionId);
  } catch {
    // Private mode or storage disabled: reconnecting then needs a new login
  }
}

export function loadSession(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Nothing to clear
  }
}
