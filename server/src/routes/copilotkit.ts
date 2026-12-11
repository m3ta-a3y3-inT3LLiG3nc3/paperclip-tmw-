import { Router, type RequestHandler } from "express";
import { BuiltInAgent, CopilotRuntime } from "@copilotkit/runtime/v2";
import { createCopilotExpressHandler } from "@copilotkit/runtime/v2/express";
import { assertBoard } from "./authz.js";

/**
 * In-app board copilot, served by the CopilotKit runtime (AG-UI over SSE).
 *
 * Mounted on the `/api` router, so the browser reaches it at `/api/copilotkit`
 * (`GET /info`, `POST /agent/:agentId/run`, ...). Only signed-in board users
 * can call it, and board mutations still pass the trusted-origin guard that
 * the `/api` router applies before this router.
 *
 * Configuration (all server-side, never `VITE_*`):
 * - `PAPERCLIP_COPILOT_ENABLED=false` turns the copilot off.
 * - `PAPERCLIP_COPILOT_MODEL` picks the model, as `provider/model`
 *   (for example `anthropic/claude-sonnet-4-5` or `openai/gpt-6-luna`).
 * - The provider key comes from `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` or
 *   `GOOGLE_API_KEY`. Without a model override, the first key found picks
 *   the provider's default model.
 */

const BASE_PATH = "/copilotkit";

const DEFAULT_MODELS: Array<{ envKey: string; model: string }> = [
  { envKey: "ANTHROPIC_API_KEY", model: "anthropic/claude-sonnet-4-5" },
  { envKey: "OPENAI_API_KEY", model: "openai/gpt-6-luna" },
  { envKey: "GOOGLE_API_KEY", model: "google/gemini-3.8-flash" },
];

const COPILOT_PROMPT = [
  "You are the Paperclip board copilot, an assistant inside Paperclip, the app people use to manage AI agents for work.",
  "Paperclip organizes work by company: each company has agents, projects, issues (tasks), approvals, routines and spend.",
  "Use the context the app shares with you (current company, current page) to ground your answers.",
  "When the user asks to go somewhere in the app, call the navigateTo tool with a path inside the current company.",
  "Be concise. You cannot approve, spend, or change data yourself; tell the user where in the app to do it.",
].join(" ");

export function resolveCopilotModel(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.PAPERCLIP_COPILOT_ENABLED?.trim().toLowerCase() === "false") return null;
  const override = env.PAPERCLIP_COPILOT_MODEL?.trim();
  if (override) return override;
  return DEFAULT_MODELS.find(({ envKey }) => Boolean(env[envKey]?.trim()))?.model ?? null;
}

const requireBoardForCopilot: RequestHandler = (req, _res, next) => {
  if (req.path === BASE_PATH || req.path.startsWith(`${BASE_PATH}/`)) assertBoard(req);
  next();
};

export function copilotkitRoutes(env: NodeJS.ProcessEnv = process.env) {
  const router = Router();
  const model = resolveCopilotModel(env);

  if (!model) {
    router.use(BASE_PATH, (_req, res) => {
      res.status(503).json({
        error: "Copilot is not configured",
        hint: "Set ANTHROPIC_API_KEY, OPENAI_API_KEY or GOOGLE_API_KEY (and optionally PAPERCLIP_COPILOT_MODEL) on the server.",
      });
    });
    return router;
  }

  const runtime = new CopilotRuntime({
    agents: {
      default: new BuiltInAgent({ model, prompt: COPILOT_PROMPT }),
    },
  });

  router.use(requireBoardForCopilot);
  router.use(
    createCopilotExpressHandler({
      runtime,
      basePath: BASE_PATH,
      // Same origin as the board UI; the board session cookie must not be
      // usable from other origins.
      cors: false,
    }),
  );
  return router;
}
