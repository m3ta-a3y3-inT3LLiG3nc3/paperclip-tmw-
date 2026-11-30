import { useQuery } from "@tanstack/react-query";
import {
  CopilotKitProvider,
  CopilotPopup,
  useAgentContext,
  useFrontendTool,
} from "@copilotkit/react-core/v2";
import "@copilotkit/react-core/v2/styles.css";
import { z } from "zod";
import { apiFetch } from "../../api/client";
import { useCompany } from "../../context/CompanyContext";
import { useLocation, useNavigate } from "@/lib/router";

/** Same-origin CopilotKit runtime served by the Paperclip server (server/src/routes/copilotkit.ts). */
export const COPILOT_RUNTIME_URL = "/api/copilotkit";

/**
 * The runtime answers `/info` only when the server has a model key configured
 * (it returns 503 otherwise), so the copilot stays hidden on instances that
 * have not opted in instead of showing a chat that cannot answer.
 */
function useCopilotAvailable(): boolean {
  const { data } = useQuery({
    queryKey: ["copilotkit", "available"],
    queryFn: async () => {
      const res = await apiFetch(`${COPILOT_RUNTIME_URL}/info`, { credentials: "same-origin" });
      return res.ok;
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
  return data === true;
}

const navigateToParameters = z.object({
  path: z
    .string()
    .describe(
      "Path inside the current company, without the company prefix, e.g. 'issues', 'agents', 'approvals', 'projects', 'costs', 'routines', 'dashboard'.",
    ),
});

function BoardCopilotBridge() {
  const { selectedCompany } = useCompany();
  const location = useLocation();
  const navigate = useNavigate();

  useAgentContext({
    description: "The Paperclip company the user is working in",
    value: selectedCompany
      ? { id: selectedCompany.id, name: selectedCompany.name, issuePrefix: selectedCompany.issuePrefix }
      : "No company selected",
  });

  useAgentContext({
    description: "The page of the Paperclip board the user is looking at (URL path)",
    value: location.pathname,
  });

  useFrontendTool(
    {
      name: "navigateTo",
      description: "Open a page of the Paperclip board for the user, inside the current company.",
      parameters: navigateToParameters,
      handler: async ({ path }) => {
        const cleaned = path.trim().replace(/^\/+/, "");
        navigate(`/${cleaned}`);
        return `Opened /${cleaned}`;
      },
    },
    [navigate],
  );

  return null;
}

/**
 * In-app board copilot: a floating CopilotKit chat that knows which company and
 * page the user is on and can navigate the board. Rendered once per company
 * shell; hidden when the server has no copilot model configured.
 */
export function BoardCopilot() {
  const available = useCopilotAvailable();
  if (!available) return null;

  return (
    <CopilotKitProvider runtimeUrl={COPILOT_RUNTIME_URL} credentials="same-origin" showDevConsole={false}>
      <BoardCopilotBridge />
      <CopilotPopup
        labels={{
          modalHeaderTitle: "Paperclip copilot",
          welcomeMessageText: "Ask about this company, or tell me where to go on the board.",
          chatInputPlaceholder: "Ask the copilot...",
        }}
      />
    </CopilotKitProvider>
  );
}
