import assert from "node:assert/strict";
import {
  fitModelTurn,
  trimHistory,
  TOOLS,
  requestFor,
  responseFrom,
} from "./web/engine.mjs";
import { ADVANCED_TOOLS } from "./web/advanced-engine.mjs";
const tools = [...TOOLS, ...ADVANCED_TOOLS];
for (const textMode of [false, true])
  for (const context of [4096, 8192, 16384]) {
    const input = {
      mode: "build",
      project: "/fixture",
      files: Array.from({ length: 1600 }, (_, i) => `src/module-${i}.py`),
      textMode,
      tools,
      context,
      replyTokens: 4096,
      instructions: "Preserve the fixture license.",
      notes: "Inspected backend; mobile/deployment remain. No tests executed.",
      task: "Analyse backend and mobile. Do not run tests or use production SSH.",
      extra:
        "Computer access is ON\n" + "Built-in desktop guidance. ".repeat(1200),
      progress: "Actual task ledger: read src/one.py.\n".repeat(120),
    };
    const turn = fitModelTurn(input);
    assert(turn.adapted);
    assert(turn.system.includes(input.task));
    assert(turn.system.includes(input.notes));
    assert(turn.system.includes("Preserve the fixture license."));
    assert(turn.reservedTokens < context - 800);
    const original = [
      { role: "user", content: "Explain the project" },
      {
        role: "tool",
        name: "read_file",
        callId: "a",
        content: JSON.stringify({
          path: "src/one.py",
          content: "source ".repeat(30000),
        }),
      },
    ];
    const frozen = JSON.stringify(original);
    const history = trimHistory(original, context, {
      reservedTokens: turn.reservedTokens,
    });
    assert.equal(JSON.stringify(original), frozen);
    assert(history.compacted);
    const req = requestFor(
      {
        provider: "openai",
        endpoint: "http://localhost:9999/v1",
        model: "fixture",
        context,
        maxTokens: turn.maxTokens,
        temperature: 0,
        streaming: false,
      },
      [{ role: "system", content: turn.system }, ...history.messages],
      turn.tools,
      textMode,
    );
    assert.equal(req.body.max_tokens, input.replyTokens);
    if (turn.tools.some((t) => t.name === "cymalika_tools")) {
      const changed = fitModelTurn({
        ...input,
        preferred: ["request_command"],
      });
      assert(changed.tools.some((t) => t.name === "request_command"));
      assert(!changed.tools.some((t) => t.name === "unknown_tool"));
    }
  }
const readonly = fitModelTurn({
  mode: "ask",
  project: "/fixture",
  files: [],
  textMode: false,
  tools: TOOLS.filter((t) =>
    ["read_file", "list_files", "search_project"].includes(t.name),
  ),
  context: 4096,
  replyTokens: 1024,
  extra: "large ".repeat(10000),
  preferred: ["request_command"],
});
assert(!readonly.tools.some((t) => t.name === "request_command"));
console.log(
  "PASS: Full-access-scale tool catalogs fit 4K/8K/16K requests in both protocols, preserve instructions and full chat, dynamically select permitted tools and respect read-only modes.",
);

assert.equal(
  responseFrom("openai", {
    choices: [{ finish_reason: "length", message: { content: "partial" } }],
  }).truncated,
  true,
);
assert.equal(
  responseFrom("ollama", {
    message: { content: "complete" },
    done_reason: "stop",
  }).truncated,
  false,
);

const { newStream, streamLine, streamResult } =
  await import("./web/advanced-engine.mjs");
for (const provider of ["openai", "anthropic", "ollama"]) {
  const stream = newStream(provider);
  streamLine(
    stream,
    JSON.stringify(
      provider === "openai"
        ? {
            choices: [
              { delta: { content: "partial" }, finish_reason: "length" },
            ],
          }
        : provider === "ollama"
          ? {
              message: { content: "partial" },
              done: true,
              done_reason: "length",
            }
          : {
              type: "content_block_delta",
              delta: { text: "partial", stop_reason: "max_tokens" },
            },
    ),
  );
  assert.equal(responseFrom(provider, streamResult(stream)).truncated, true);
}

const reminders = [
  { role: "user", content: "original task" },
  ...Array.from({ length: 30 }, (_, i) => ({
    role: "user",
    internal: true,
    content: `recovery ${i} ` + "old ledger ".repeat(100),
  })),
  { role: "assistant", content: "progress" },
];
const requestCopy = trimHistory(reminders, 4096).messages;
assert.equal(
  requestCopy.filter(
    (m) => m.role === "user" && m.internal && m.content.startsWith("recovery"),
  ).length,
  1,
);
assert.equal(reminders.length, 32);

const { checkpointMessages } = await import("./web/engine.mjs");
const checkpoint = checkpointMessages(
  "Read only; no tests",
  "backend inspected",
  Array.from({ length: 12 }, (_, i) => ({
    name: "read_file",
    args: { path: `src/${i}.py` },
    result: { content: "source ".repeat(5000) },
  })),
  4096,
);
assert(checkpoint[1].content.includes("Read only; no tests"));
assert(checkpoint[1].content.includes("backend inspected"));
for (let i = 0; i < 12; i++)
  assert(checkpoint[1].content.includes(`src/${i}.py`));
assert(JSON.stringify(checkpoint).length < 4096 * 2.5);

const wrappedCommand = responseFrom("openai", {
  choices: [
    {
      message: {
        tool_calls: [
          {
            function: {
              name: "request_command",
              arguments: JSON.stringify({
                args: { command: "pwd", reason: "check" },
              }),
            },
          },
        ],
      },
    },
  ],
});
assert.deepEqual(wrappedCommand.toolCalls[0].args, {
  command: "pwd",
  reason: "check",
});
const customArgs = responseFrom("openai", {
  choices: [
    {
      message: {
        tool_calls: [
          {
            function: {
              name: "mcp_custom",
              arguments: { args: { command: "data" } },
            },
          },
        ],
      },
    },
  ],
});
assert.deepEqual(customArgs.toolCalls[0].args, { args: { command: "data" } });

const autoRequest = requestFor(
  {
    provider: "openai",
    endpoint: "https://example.test/v1",
    model: "existing",
    context: 16384,
    maxTokens: 0,
    temperature: 0,
  },
  [{ role: "user", content: "hello" }],
  [],
  false,
);
assert(!("max_tokens" in autoRequest.body));
const autoOllama = requestFor(
  {
    provider: "ollama",
    endpoint: "http://localhost:11434",
    model: "existing",
    context: 16384,
    maxTokens: 0,
    temperature: 0,
  },
  [{ role: "user", content: "hello" }],
  [],
  false,
);
assert.equal(autoOllama.body.options.num_predict, -1);
const customPrompt = fitModelTurn({
  mode: "build",
  project: "/fixture",
  files: [],
  textMode: false,
  tools: [],
  context: 8192,
  replyTokens: 0,
  agentPrompt:
    "Use the owner's chosen voice. Discuss any topic the selected model supports.",
});
assert.equal(customPrompt.maxTokens, 0);
assert(customPrompt.system.includes("owner's chosen voice"));
