import { lazy, Suspense, useEffect, useState } from "react";
import { apiFetch } from "../../api/client";

/** Same-origin CopilotKit runtime served by the Paperclip server (server/src/routes/copilotkit.ts). */
export const COPILOT_RUNTIME_URL = "/api/copilotkit";

const BoardCopilotChat = lazy(() => import("./BoardCopilotChat"));

/**
 * The runtime answers `/info` only when the server has a model key configured
 * (it returns 503 otherwise), so the copilot stays hidden on instances that
 * have not opted in instead of showing a chat that cannot answer.
 */
function useCopilotAvailable(): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let cancelled = false;
    apiFetch(`${COPILOT_RUNTIME_URL}/info`, { credentials: "same-origin" })
      .then((res) => {
        if (!cancelled) setAvailable(res.ok);
      })
      .catch(() => {
        if (!cancelled) setAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return available;
}

/**
 * In-app board copilot. Rendered once per company shell. CopilotKit is loaded
 * only when the server has a copilot model configured, so instances without
 * one never download it.
 */
export function BoardCopilot() {
  const available = useCopilotAvailable();
  if (!available) return null;
  return (
    <Suspense fallback={null}>
      <BoardCopilotChat />
    </Suspense>
  );
}
