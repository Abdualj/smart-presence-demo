import { BACKEND_URL } from "./backend-url";
import { DEMO } from "./demo/config";
import { getFakeBackend } from "./demo/fake-backend";

// Every HTTP call to the backend goes through here. In the demo the fake
// backend answers in the browser, with the same JSON the real one sends.
export async function backendFetch(path: string, init?: RequestInit) {
  if (!DEMO) return fetch(`${BACKEND_URL}${path}`, init);

  if (init?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const { status, body } = getFakeBackend().handleHttp(path, init?.method ?? "GET");
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
