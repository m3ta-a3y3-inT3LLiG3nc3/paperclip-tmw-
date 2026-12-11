import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { copilotkitRoutes, resolveCopilotModel } from "./copilotkit.js";

// The board copilot turns on only when the server has a model key. It answers
// signed-in board users only, and it reports 503 when no model is configured.

describe("resolveCopilotModel", () => {
  it("returns null when no provider key is set", () => {
    expect(resolveCopilotModel({})).toBeNull();
  });

  it("picks the default model of the first provider key it finds", () => {
    expect(resolveCopilotModel({ OPENAI_API_KEY: "sk-test" })).toBe("openai/gpt-6-luna");
    expect(resolveCopilotModel({ ANTHROPIC_API_KEY: "k", OPENAI_API_KEY: "k" })).toBe("anthropic/claude-sonnet-4-5");
  });

  it("uses the model override and respects the off switch", () => {
    expect(resolveCopilotModel({ PAPERCLIP_COPILOT_MODEL: "google/gemini-3.8-flash" })).toBe("google/gemini-3.8-flash");
    expect(resolveCopilotModel({ PAPERCLIP_COPILOT_ENABLED: "false", OPENAI_API_KEY: "k" })).toBeNull();
  });
});

function makeApp(env: NodeJS.ProcessEnv, actorType: "board" | "none") {
  const app = express();
  app.use((req, _res, next) => {
    (req as unknown as { actor: { type: string } }).actor = { type: actorType };
    next();
  });
  const api = express.Router();
  api.use(copilotkitRoutes(env));
  app.use("/api", api);
  app.use((err: { status?: number; message: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(err.status ?? 500).json({ error: err.message });
  });
  return app;
}

describe("copilotkitRoutes", () => {
  it("serves runtime info with the default agent to a board user", async () => {
    const res = await request(makeApp({ OPENAI_API_KEY: "sk-test" }, "board")).get("/api/copilotkit/info");
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.agents)).toContain("default");
  });

  it("refuses callers without board access", async () => {
    const res = await request(makeApp({ OPENAI_API_KEY: "sk-test" }, "none")).get("/api/copilotkit/info");
    expect(res.status).toBe(403);
  });

  it("returns 503 when no model is configured", async () => {
    const res = await request(makeApp({}, "board")).get("/api/copilotkit/info");
    expect(res.status).toBe(503);
  });
});
