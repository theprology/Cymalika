import assert from "node:assert/strict";
import {
  createProgressGuard,
  requestFor,
  isVerificationResult,
  previousVerificationCommands,
  requiresRuntimeVerification,
  terminalInspectionEvidence,
} from "./web/engine.mjs";
const shellRead = {
  name: "request_command",
  args: { command: "sed -n '1,80p' src/app.py; cat deployment/compose.json" },
};
assert.equal(
  isVerificationResult(
    {
      name: "request_command",
      args: { command: "sed -n '1,80p' tests/test_worker.py" },
    },
    { exit_code: 0, output: "test source" },
  ),
  false,
);
assert.equal(
  isVerificationResult(
    {
      name: "request_command",
      args: {
        command:
          "cat tests/test_worker.py; python3 -m unittest tests.test_worker",
      },
    },
    { exit_code: 0, output: "OK" },
  ),
  true,
);
assert.deepEqual(
  terminalInspectionEvidence(shellRead, {
    exit_code: 0,
    output: "source text",
  }),
  ["src/app.py", "deployment/compose.json"],
);
assert.deepEqual(
  terminalInspectionEvidence(shellRead, { exit_code: 1, output: "failed" }),
  [],
);
assert.deepEqual(
  terminalInspectionEvidence(
    { name: "request_command", args: { command: "wc -l src/app.py; ls src" } },
    { exit_code: 0, output: "80 src/app.py" },
  ),
  [],
);
const shellProgress = createProgressGuard({
  task: "Read-only analysis of the project",
  files: ["src/app.py", "src/other.py"],
});
for (let i = 0; i < 3; i++)
  shellProgress.observe(shellRead, {
    exit_code: 0,
    output: "def actual_source(): pass",
  });
assert(shellProgress.recover(), "Repeated shell reads must trigger coaching");
assert(
  shellProgress
    .prompt()
    .includes("paths observed through successful terminal reads"),
);
assert(
  shellProgress
    .tools([{ name: "request_command" }])
    .some((t) => t.name === "request_command"),
  "Coaching must retain authorized tools",
);
for (const task of [
  "Analyse readiness blockers, test coverage and deployment evidence from source.",
  "Finish a substantive read-only analysis. Explain integration gaps and readiness blockers. Do not edit files, install dependencies, run scans, start workers or connect to production. Distinguish source evidence from things not verified at runtime.",
  "Review validation and tests; do not run checks.",
  "Do not run the tests or verify runtime readiness.",
  "Describe how tests run and discuss validation coverage.",
])
  assert.equal(requiresRuntimeVerification(task), false, task);
for (const task of [
  "Inspect the modules and run the existing checks.",
  "Run the existing tests and verify readiness.",
  "Do not deploy; run the existing tests.",
  "Read the code, then verify runtime behavior.",
])
  assert.equal(requiresRuntimeVerification(task), true, task);
const read = { name: "read_file", args: { path: "src/app.py" } },
  search = { name: "search_project", args: { query: "missing" } };
const original = {
  path: "src/app.py",
  content: "def total(): return 2",
  hash: "original",
};
const g = createProgressGuard();
assert.equal(g.before(read), null);
g.observe(read, original);
assert.equal(
  g.before({ ...read, args: { path: "./src/app.py" } }).tool_result.hash,
  "original",
);
assert.equal(g.before(read).reused, true);
assert.equal(g.recover().attempt, 1);
assert(
  g
    .tools([{ name: "read_file" }, { name: "request_edit" }])
    .some((t) => t.name === "read_file"),
);
g.observe(
  { name: "request_edit", args: { path: "src/app.py" } },
  { status: "saved" },
);
assert.equal(
  g.before(read),
  null,
  "A saved edit invalidates the observation cache",
);
g.observe(read, { ...original, hash: "updated" });
const refresh = {
  name: "read_file",
  args: { path: "src/app.py", refresh: true },
};
assert.equal(g.before(refresh), null);
g.observe(refresh, { ...original, hash: "external" });
assert.equal(
  g.before(refresh),
  null,
  "Explicit fresh reads remain available after recovery",
);
const cmd = {
  name: "request_command",
  args: { command: "python3 -m unittest" },
};
g.observe(cmd, { exit_code: 1, output: "failed" });
assert(
  g.before(cmd) === null,
  "Command polling remains available; failures stay in the progress ledger",
);
g.observe(
  { name: "request_edit", args: { path: "src/app.py" } },
  { status: "saved" },
);
assert.equal(g.before(cmd), null, "Tests may run again after a fix");
const denied = {
  name: "request_edit",
  args: { path: "other.py", content: "change" },
};
g.observe(denied, { status: "rejected" });
g.observe(
  { name: "request_command", args: { command: "unrelated check" } },
  { exit_code: 0 },
);
assert(
  g.before(denied).repeated,
  "An unrelated change never overrides rejection",
);
const b = createProgressGuard();
b.observe(search, []);
b.observe({ ...search, args: { query: "also missing" } }, []);
assert(b.recover(), "Different empty searches still trigger recovery");
b.observe(cmd, {
  exit_code: 2,
  output: JSON.stringify({
    state: "not_configured",
    missing_configuration: ["DATABASE_URL", "MANIFEST_PATH"],
    workers_started: false,
  }),
});
b.observe(read, original);
b.before(read);
b.before(read);
assert(b.recover().blocker);
assert.deepEqual(
  b.tools([{ name: "read_file" }, { name: "request_command" }]),
  [{ name: "read_file" }, { name: "request_command" }],
);
assert.match(b.prompt(), /DATABASE_URL/);
assert.match(b.prompt(), /not an uninspected live server/);
const history = requestFor(
  {
    provider: "ollama",
    endpoint: "http://localhost:11434",
    model: "existing",
    context: 4096,
    maxTokens: 1000,
  },
  [
    {
      role: "assistant",
      content: "Checking",
      toolCalls: [{ name: "read_file", args: { path: "source.py" } }],
    },
  ],
  [],
  true,
);
assert.match(
  history.body.messages[0].content,
  /source.py/,
  "Text fallback preserves action arguments alongside progress prose",
);
const snapshots = createProgressGuard(),
  snap = { name: "browser_read", args: {} };
snapshots.observe(snap, { snapshot: "a", text: "Loading" });
assert.equal(
  snapshots.before(snap),
  null,
  "Browser observations must stay fresh",
);
snapshots.observe(snap, { snapshot: "b", text: "Loaded" });
assert.equal(snapshots.before(snap), null);
console.log(
  "PASS: repeated reads/searches/actions, rejected-action persistence, fresh observations after edits, bounded external refresh, configuration blockers, and preserved action history.",
);

const partial = createProgressGuard(),
  first = {
    name: "read_file",
    args: { path: "large.py", start_line: 1, line_count: 2 },
  };
partial.observe(first, {
  path: "large.py",
  hash: "all-bytes",
  partial: true,
  start_line: 1,
  end_line: 2,
  total_lines: 4,
  content: "first half",
});
assert(
  partial.before({
    name: "request_edit",
    args: { path: "large.py", content: "partial replacement" },
  }).repeated,
);
partial.observe(
  {
    name: "read_file",
    args: { path: "large.py", start_line: 3, line_count: 2 },
  },
  {
    path: "large.py",
    hash: "all-bytes",
    partial: true,
    start_line: 3,
    end_line: 4,
    total_lines: 4,
    content: "second half",
  },
);
assert.equal(
  partial.before({
    name: "request_edit",
    args: { path: "large.py", content: "complete replacement" },
  }),
  null,
);
console.log(
  "PASS: partial file reads cannot silently replace unseen file contents.",
);

const cycle = createProgressGuard();
cycle.observe(
  { name: "read_file", args: { path: "compose.json" } },
  { content: "services", hash: "compose" },
);
cycle.observe(
  { name: "read_file", args: { path: "check.py" } },
  { content: "readiness", hash: "check" },
);
assert(
  cycle.before({ name: "read_file", args: { path: "compose.json" } }).reused,
);
assert(cycle.before({ name: "read_file", args: { path: "check.py" } }).reused);
assert(cycle.recover(), "Alternating repeated files must trigger recovery too");
console.log(
  "PASS: alternating file-read cycles are detected, not just adjacent duplicates.",
);

const exploration = createProgressGuard({ requireValidation: true });
for (let i = 0; i < 6; i++)
  exploration.observe(
    { name: "read_file", args: { path: "module" + i + ".py" } },
    { content: "source" + i, hash: "hash" + i },
  );
assert(
  exploration.recover(),
  "Verification tasks need a bounded exploration phase even when every file differs",
);
assert(
  exploration
    .tools([{ name: "read_file" }, { name: "request_command" }])
    .some((t) => t.name === "read_file"),
);
assert.match(exploration.prompt(), /source inspection alone/);
console.log(
  "PASS: prolonged unique discovery is redirected toward requested validation.",
);

const priorCall = {
  id: "verified-check",
  name: "request_command",
  args: { command: ".venv/bin/python scripts/check_runtime.py" },
};
const priorResult = {
  exit_code: 2,
  output: '{"missing_configuration":["DATABASE_URL"]}',
};
const prior = [
  { role: "assistant", toolCalls: [priorCall] },
  {
    role: "tool",
    callId: "verified-check",
    content: JSON.stringify(priorResult),
  },
];
assert.deepEqual(previousVerificationCommands(prior), [priorCall.args.command]);
const remembered = createProgressGuard({
  requireValidation: true,
  history: prior,
});
assert.match(remembered.prompt(), /scripts\/check_runtime.py/);
assert.equal(
  remembered.verificationPending,
  true,
  "Historical checks never satisfy current verification",
);
const help = {
  name: "request_command",
  args: { command: "python -m manager inspect --help" },
};
assert.equal(
  isVerificationResult(help, { exit_code: 0, output: "usage" }),
  false,
);
remembered.observe(help, {
  exit_code: 127,
  output: "command not found: python",
});
assert.equal(remembered.verificationPending, true);
remembered.observe(priorCall, priorResult);
assert.equal(remembered.verificationPending, false);
console.log(
  "PASS: historical check invocations survive compaction without becoming fresh evidence or approval; help and missing executables do not count as verification.",
);

const overlapGuard = createProgressGuard();
for (const end of [120, 80, 40]) {
  overlapGuard.observe(
    {
      name: "read_file",
      args: { path: "README.md", start_line: 1, line_count: end },
    },
    {
      hash: "same",
      partial: true,
      start_line: 1,
      end_line: end,
      total_lines: 200,
      content: "docs",
    },
  );
}
assert.equal(
  overlapGuard.recover()?.attempt,
  1,
  "Smaller overlapping documentation ranges must not reset repetition detection",
);
console.log("PASS: overlapping documentation reads trigger bounded recovery.");

const analysisRecovery = createProgressGuard({
  task: "Read-only analysis of the source implementation",
});
analysisRecovery.observe(read, original);
analysisRecovery.before(read);
analysisRecovery.before(read);
assert(analysisRecovery.recover());
assert(analysisRecovery.tools([{ name: "read_file" }]).length);
assert.match(analysisRecovery.prompt().slice(0, 1600), /previously unread/);
analysisRecovery.observe(
  { name: "read_file", args: { path: "src/other.py" } },
  { ...original, hash: "other" },
);
assert.equal(analysisRecovery.recover(), null);

const projectAnalysis = createProgressGuard({ task: "read-only analysis" });
projectAnalysis.observe(
  { name: "list_files", args: { query: "" } },
  {
    files: [
      "chosenbbh/scanner_jobs.py",
      "mobile/lib/api_client.dart",
      "deployment/compose.yml",
      "tests/test_scanner.py",
    ],
  },
);
for (const command of ["find . -type f", "ls chosenbbh"])
  projectAnalysis.observe(
    { name: "request_command", args: { command } },
    { exit_code: 0, output: "inventory" },
  );
assert.equal(
  projectAnalysis.before({
    name: "request_command",
    args: { command: "find chosenbbh -name '*.py'" },
  }),
  null,
  "Recovery coaches inventory repetition without withdrawing authorized commands",
);
projectAnalysis.before(read);
projectAnalysis.observe(read, original);
projectAnalysis.before(read);
projectAnalysis.before(read);
projectAnalysis.recover();
assert(
  projectAnalysis
    .tools([
      { name: "read_file" },
      { name: "list_files" },
      { name: "request_command" },
    ])
    .some((t) => t.name === "read_file"),
);
assert.equal(projectAnalysis.tools([{ name: "request_command" }]).length, 1);
assert.match(
  projectAnalysis.prompt().slice(0, 1600),
  /mobile\/lib\/api_client/,
);

const indexedAnalysis = createProgressGuard({
  task: "read-only analysis",
  files: [
    "chosenbbh/server.py",
    "mobile/lib/api_client.dart",
    "deployment/compose.yml",
    "tests/test_scanner.py",
  ],
});
indexedAnalysis.observe(
  { name: "read_file", args: { path: "chosenbbh/server.py" } },
  original,
);
assert.match(
  indexedAnalysis.prompt().slice(0, 1600),
  /mobile\/lib\/api_client/,
);
assert.match(indexedAnalysis.prompt().slice(0, 1600), /deployment\/compose/);

// MCP observations retain empty results and reuse default-equivalent pagination.
const githubRead = {
  name: "ext_github_branches",
  parameters: {
    properties: { page: { default: 1 }, perPage: { default: 100 } },
  },
};
const integrations = createProgressGuard({
  task: "Test GitHub and Hostinger connections then report",
  readOnlyTools: [githubRead],
});
const branches = { name: githubRead.name, args: { perPage: 100 } };
const emptyBranches = { content: [{ type: "text", text: "[]" }] };
integrations.observe(branches, emptyBranches);
const replay = integrations.before({
  name: githubRead.name,
  args: { perPage: 100, page: 1 },
});
assert.equal(replay.reused, true);
assert.deepEqual(replay.tool_result, emptyBranches);
assert.match(
  integrations.prompt().slice(0, 1600),
  /empty arrays are successful/,
);
assert.match(integrations.prompt().slice(0, 1600), /\[\]/);
integrations.observe(
  { name: "remote_command", args: { connection: "vps", command: "hostname" } },
  { exit_code: 0, output: "srv1622346" },
);
assert.match(integrations.prompt().slice(0, 1600), /srv1622346/);
assert.equal(
  integrations.before(branches),
  null,
  "Remote commands invalidate cached observations",
);
const deniedMCP = createProgressGuard({ readOnlyTools: [githubRead] });
deniedMCP.observe(branches, { status: "rejected" });
assert.match(deniedMCP.before(branches).error, /rejected/);
const failedRead = createProgressGuard({ readOnlyTools: [githubRead] });
failedRead.observe(branches, {
  isError: true,
  content: [{ type: "text", text: "network failed" }],
});
assert.equal(
  failedRead.before(branches),
  null,
  "Failed MCP reads remain retryable",
);
const write = createProgressGuard();
write.observe(
  { name: "ext_write", args: { body: "change" } },
  { content: [{ type: "text", text: "saved" }] },
);
assert.equal(
  write.before({ name: "ext_write", args: { body: "change" } }),
  null,
  "MCP writes are never cached as observations",
);
console.log(
  "PASS: MCP read replay, pagination defaults, successful empty evidence, remote-command invalidation, rejection persistence and retryable failures.",
);

integrations.before(branches);
integrations.observe(branches, emptyBranches);
integrations.before(branches);
integrations.before(branches);
integrations.recover();
assert(
  !integrations
    .prompt()
    .includes(
      "Recovery: continue the analysis by reading previously unread source",
    ),
);
assert.match(integrations.prompt(), /deliver the final report/);
