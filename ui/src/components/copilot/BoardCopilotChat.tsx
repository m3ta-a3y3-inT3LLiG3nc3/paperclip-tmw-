import {
  CopilotKitProvider,
  CopilotPopup,
  useAgentContext,
  useFrontendTool,
} from "@copilotkit/react-core/v2";
import "@copilotkit/react-core/v2/styles.css";
import { z } from "zod";
import { useCompany } from "../../context/CompanyContext";
import { useLocation, useNavigate } from "@/lib/router";
import { COPILOT_RUNTIME_URL } from "./BoardCopilot";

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
 * The CopilotKit chat itself: a floating popup that knows which company and
 * page the user is on and can navigate the board. Loaded lazily by
 * BoardCopilot once the server reports a configured copilot.
 */
export default function BoardCopilotChat() {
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
