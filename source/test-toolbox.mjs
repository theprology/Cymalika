import assert from "node:assert/strict";
import {
  projectCodeMap,
  sourceDeclarations,
  projectCheckCommands,
  serverInspectionCommand,
  ADVANCED_TOOLS,
  permittedTools,
} from "./web/advanced-engine.mjs";
import { requestFor, responseFrom } from "./web/engine.mjs";
const files = [
  "src/main.py",
  "src/worker.py",
  "test_worker.py",
  "package.json",
  "images/photo.png",
  "src/module.ts",
];
const page = projectCodeMap(files, { offset: 1, limit: 2 });
assert.equal(page.total, 4);
assert.deepEqual(page.files, ["src/worker.py", "test_worker.py"]);
assert.equal(page.next_offset, 3);
assert.throws(() => projectCodeMap(files, { offset: -1 }));
const symbols = sourceDeclarations(
  "class Worker:\n    async def run(self):\n        pass\nexport const start = () => {};\nfunc (s *Server) Serve() {}",
  10,
);
assert.deepEqual(
  symbols.map((x) => [x.name, x.line]),
  [
    ["Worker", 10],
    ["run", 11],
    ["start", 13],
    ["Serve", 14],
  ],
);
const checks = projectCheckCommands(files, {
  "package.json": JSON.stringify({
    scripts: {
      test: "node --test",
      lint: "eslint .",
      postinstall: "unsafe",
      "test;bad": "unsafe",
    },
  }),
});
assert.equal(checks.executed, false);
assert(checks.checks.some((x) => x.command === "npm run test"));
assert(
  !checks.checks.some(
    (x) => x.command.includes("bad") || x.command.includes("postinstall"),
  ),
);
assert.throws(() =>
  projectCheckCommands(files, { "package.json": "broken JSON" }),
);
assert.match(
  serverInspectionCommand({ service: "chosenbbh.service" }),
  /systemctl status/,
);
assert.match(
  serverInspectionCommand({ service: "chosenbbh.service", lines: 50 }, true),
  /journalctl --no-pager -n 50/,
);
for (const service of ["-x", "a;rm", "a$(id)", "a b", "a\nb"])
  assert.throws(() => serverInspectionCommand({ service }));
assert.throws(() =>
  serverInspectionCommand({ service: "valid", lines: 501 }, true),
);
const access = { files: true, commands: true, git: true };
const ask = permittedTools([], "ask", access).map((t) => t.name),
  build = permittedTools([], "build", access).map((t) => t.name);
for (const name of [
  "code_map",
  "code_symbols",
  "code_references",
  "project_checks",
  "memory_search",
])
  assert(ask.includes(name));
for (const name of [
  "run_checks",
  "server_status",
  "server_logs",
  "git_checkpoint",
]) {
  assert(!ask.includes(name));
  assert(build.includes(name));
}
for (const provider of ["openai", "ollama", "anthropic"]) {
  const settings = {
    provider,
    endpoint: "https://fixture.invalid",
    model: "existing-model",
    context: 16384,
    maxTokens: 1024,
  };
  const req = requestFor(
    settings,
    [{ role: "user", content: "Use project tools" }],
    ADVANCED_TOOLS,
    false,
  );
  assert(
    req.body.tools.some((t) => (t.function?.name || t.name) === "code_symbols"),
  );
  const text = requestFor(
    settings,
    [{ role: "user", content: "Use project tools" }],
    ADVANCED_TOOLS,
    true,
  );
  assert(text.body.messages.length);
  const reply =
    provider === "anthropic"
      ? {
          content: [
            {
              type: "text",
              text: '{"action":"code_symbols","arguments":{"path":"worker.py"}}',
            },
          ],
        }
      : provider === "ollama"
        ? {
            message: {
              content:
                '{"action":"code_symbols","arguments":{"path":"worker.py"}}',
            },
          }
        : {
            choices: [
              {
                message: {
                  content:
                    '{"action":"code_symbols","arguments":{"path":"worker.py"}}',
                },
              },
            ],
          };
  assert.equal(
    responseFrom(provider, reply, true).toolCalls[0].name,
    "code_symbols",
  );
}
console.log(
  "PASS: code navigation, check discovery, server-command isolation, read-only modes and native/text tool schemas across three provider formats.",
);

const { remoteTaskRoute } = await import("./web/advanced-engine.mjs");
assert.equal(
  remoteTaskRoute("Read api.py. Do not run commands or access production.", [
    { enabled: true },
  ]),
  false,
);
assert.equal(
  remoteTaskRoute("Do not touch the phone; check the Hostinger server", [
    { enabled: true },
  ]),
  true,
);
assert.equal(
  remoteTaskRoute("Check the Hostinger server without changing files", [
    { enabled: true },
  ]),
  true,
);
console.log(
  "PASS: negated server actions do not misroute read-only code questions.",
);

const { isCredentialLocationTask } = await import("./web/advanced-engine.mjs");
assert.equal(
  isCredentialLocationTask(
    "Find the saved HackerOne token in this project. Do not run commands or read secret values.",
  ),
  true,
);
assert.equal(
  isCredentialLocationTask("Use credential_locations to find the saved path."),
  true,
);
assert.equal(
  isCredentialLocationTask(
    "Analyze the project and find its token configuration",
  ),
  false,
);

const { deploymentContinuation } = await import("./web/advanced-engine.mjs");
assert.equal(
  deploymentContinuation(
    "Deploy ChosenBBH to the saved VPS",
    "No deploy was performed: no artifacts on the host. Say the word and I will transfer it.",
    true,
  ),
  true,
);
assert.equal(
  deploymentContinuation(
    "Deploy ChosenBBH to the saved VPS",
    "Deployment verified: API is responding and the worker heartbeat advanced.",
    true,
  ),
  false,
);
assert.equal(
  deploymentContinuation(
    "Check deployment. If backend is absent, report that and finish.",
    "Backend is absent.",
    true,
  ),
  false,
);
assert.equal(
  deploymentContinuation(
    "Explain how to deploy the app",
    "Not deployed yet.",
    true,
  ),
  false,
);
assert.equal(
  deploymentContinuation(
    "Deploy the app",
    "Which hostname should this server use? The backend is absent.",
    true,
  ),
  false,
);
assert.equal(
  deploymentContinuation(
    "Deploy the app",
    "Say the word and I will transfer it.",
    false,
  ),
  false,
);
console.log(
  "PASS: deployment deferrals require follow-through only for authorized deployment tasks, preserving specific missing-input questions and inspection-only requests.",
);
