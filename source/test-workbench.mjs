// Run the actual browser-independent app logic with a small DOM/native-bridge harness.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
class Node {
  constructor(tag = "div") {
    this.tag = tag;
    this.children = [];
    this.classList = { add() {}, remove() {}, toggle() {} };
    this.style = { setProperty() {} };
    this.dataset = {};
    this.value = "";
    this.textContent = "";
    this.open = false;
    this.ownerDocument = doc;
  }
  append(...n) {
    this.children.push(...n);
  }
  prepend(...n) {
    this.children.unshift(...n);
  }
  replaceChildren(...n) {
    this.children = n;
  }
  querySelector() {
    return null;
  }
  querySelectorAll() {
    return [];
  }
  setAttribute(k, v) {
    this[k] = v;
  }
  focus() {}
  close() {
    this.open = false;
  }
  showModal() {
    this.open = true;
  }
  remove() {}
  addEventListener() {}
}
const nodes = new Map(),
  posted = [];
let doc = {
  getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, new Node());
    return nodes.get(id);
  },
  querySelectorAll() {
    return [];
  },
  querySelector() {
    return new Node();
  },
  createElement(tag) {
    return new Node(tag);
  },
  createTextNode(text) {
    const n = new Node("#text");
    n.textContent = text;
    return n;
  },
  addEventListener() {},
  body: { dataset: {}, style: { setProperty() {} } },
  documentElement: { style: {} },
};
const context = vm.createContext({
  document: doc,
  window: {
    webkit: {
      messageHandlers: { cymalika: { postMessage: (m) => posted.push(m) } },
    },
  },
  crypto: webcrypto,
  URL,
  TextEncoder,
  TextDecoder,
  console,
  setTimeout: () => 1,
  clearTimeout() {},
  setInterval: () => 1,
  clearInterval() {},
  btoa,
  Option: class extends Node {
    constructor(label, value) {
      super("option");
      this.textContent = label;
      this.value = value;
    }
  },
});
const web = new URL("./web/", import.meta.url);
let script = "";
for (const file of [
  "engine.mjs",
  "markdown.mjs",
  "advanced-engine.mjs",
  "app.mjs",
  "features.mjs",
  "model-library.mjs",
]) {
  let text = fs.readFileSync(new URL(file, web), "utf8");
  text = text
    .replace(/^import .*\n/, "")
    .replaceAll("export const ", "const ")
    .replaceAll("export function ", "function ");
  script += "\n" + text;
}
script +=
  "\nconst actualSendForTest=send; const actualEditForTest=approveEdit; const actualCommandForTest=approveCommand; const actualReviewForTest=reviewAction;globalThis.api={coreTool:tool,reviewReal:actualReviewForTest,sendReal:actualSendForTest,queueImage,init:featureInit,tool:advancedTool,persisted,runGoal,getDesk:()=>desk,getCurrent:()=>current,setCurrent:c=>current=c,setProject:p=>project=p,setSettings:s=>settings={...settings,...s},setReview:fn=>reviewAction=fn,setSend:fn=>send=fn,setNative:fn=>native=fn,nextEpoch:()=>taskEpoch++,pendingImages:()=>pendingComputerImages,extraSystem,allTools,openTour,getTourStep:()=>tourStep,tourCount:()=>tourSteps.length};";
vm.runInContext(script, context);
assert.equal(vm.runInContext("defaults.recoveryPolicy", context), "continue");
vm.runInContext('defaults.recoveryPolicy="pause"', context);
const api = context.api;
api.init({});
api.setProject({ path: "/fixture", name: "fixture" });
api.setCurrent({
  id: "chat",
  mode: "plan",
  messages: [],
  display: [],
  created: Date.now(),
});
const r = await api.tool(
  {
    name: "propose_plan",
    args: {
      title: "A real draft",
      steps: [
        {
          title: "Add behavior",
          files: ["a.py"],
          check: "Original tests still pass",
        },
      ],
    },
  },
  "plan",
);
assert.equal(r.status, "draft");
assert.equal(api.getDesk().plans.length, 1);
assert.equal(api.getCurrent().planId, r.plan.id);
assert.equal(r.plan.status, "draft");
assert.equal(
  (await api.tool({ name: "resources_list", args: {} }, "ask")).length,
  0,
);
api.getDesk().resources.push({
  id: "workflow",
  title: "Workflow",
  kind: "skill",
  content: "Use actual command output and request approval.",
  enabled: true,
  project: "",
});
const resources = await api.tool({ name: "resources_list", args: {} }, "ask");
assert.equal(resources.length, 1);
const read = await api.tool(
  { name: "resource_read", args: { id: resources[0].id } },
  "ask",
);
assert(read.content.includes("actual command output"));
assert(
  (
    await api.tool(
      { name: "resource_search", args: { query: "approval" } },
      "ask",
    )
  ).length > 0,
);
api.getDesk().resources.push({
  id: "private",
  title: "Another project",
  project: "/other",
  content: "private",
  enabled: true,
});
await assert.rejects(
  api.tool({ name: "resource_read", args: { id: "private" } }, "ask"),
);
const goal = {
  id: "g",
  project: "/fixture",
  title: "Ship the fixture",
  objective: "Implement it",
  acceptance: "Tests pass",
  state: "paused",
  milestones: [{ id: "m", title: "Test it", done: false, evidence: "" }],
};
api.getDesk().goals.push(goal);
api.getCurrent().goalId = "g";
let reviewArgs;
api.setReview(async (title, args, execute) => {
  reviewArgs = { title, args, execute };
  return { status: "pending" };
});
await api.tool(
  { name: "goal_progress", args: { milestone: "m", evidence: "3 tests pass" } },
  "build",
);
assert.equal(goal.milestones[0].done, false);
await reviewArgs.execute();
assert.equal(goal.milestones[0].done, true);
assert.equal(goal.milestones[0].evidence, "3 tests pass");
assert.equal(goal.state, "paused");
api.setSettings({ apiKey: "session-secret" });
api.getCurrent().messages.push({
  role: "user",
  content: "inspect",
  images: [{ mime: "image/png", data: "image-secret" }],
});
api
  .getDesk()
  .audit.push({ title: "fixture", time: Date.now(), project: "/fixture" });
// Put current chat into saved history through the real goal-resume/new-chat path.
let sent = false;
api.setSend(() => {
  sent = true;
});
api.runGoal(goal);
assert(sent);
assert.equal(goal.state, "active");
assert.equal(api.getCurrent().goalId, "g");
assert(nodes.get("prompt").value.includes("Ship the fixture"));
assert(api.extraSystem().includes("Tests pass"));
api.getCurrent().messages.push({
  role: "user",
  content: "inspect",
  images: [{ mime: "image/png", data: "image-secret" }],
});
const saved = api.persisted();
const serialized = JSON.stringify(saved);
assert(!serialized.includes("session-secret"));
assert(!serialized.includes("image-secret"));
assert(serialized.includes("not retained"));
assert(
  !api
    .allTools("plan")
    .some((t) =>
      ["request_edit", "request_command", "computer_action"].includes(t.name),
    ),
);
let finishCapture;
api.setNative(() => new Promise((resolve) => (finishCapture = resolve)));
api.setReview(async (title, args, execute) => execute());
const capture = api.tool(
  { name: "browser_screenshot", args: { reason: "fixture" } },
  "build",
);
api.nextEpoch();
finishCapture({ data: "late-private-image", mime: "image/jpeg" });
assert.equal((await capture).status, "cancelled");
assert.equal(api.pendingImages().length, 0);
api.setSettings({ vision: false, model: "fixture" });
api.queueImage({ data: "fixture-image", mime: "image/png" });
const beforeSend = posted.length;
await api.sendReal();
assert.equal(posted.length, beforeSend);
assert(nodes.get("toast").textContent.includes("image support"));
console.log(
  "PASS: actual Workbench logic, plan binding, scoped resource retrieval/search, approval-gated milestone evidence, goal resume, project context, and persisted secret/image exclusion.",
);

const beforeTour = posted.length;
api.openTour();
assert.equal(api.tourCount(), 9);
assert.equal(nodes.get("tourDialog").open, true);
assert.equal(nodes.get("tourTitle").textContent, "Your coding workspace");
const tourRow = nodes.get("tourBody").children.at(-1);
await tourRow.children.at(-1).onclick();
assert.equal(api.getTourStep(), 1);
assert.equal(posted.length, beforeTour);
api.openTour(8);
await nodes.get("tourBody").children.at(-1).children.at(-1).onclick();
assert.equal(nodes.get("tourDialog").open, false);
assert.equal(api.persisted().settings.tourSeen, true);
console.log(
  "PASS: nine-step beginner tour, progress navigation, completion persistence and no model/file actions.",
);

// The real send loop must recover from chat-only claims, but never retry a rejected action.
vm.runInContext(
  `
  imageAttachments = []; attachments = []; cancelled = false; busy = false;
  settings = { ...defaults, model: "fixture", streaming: false, rounds: 8 };
  project = { path: "/fixture", name: "fixture" }; files = ["a.py"];
  native = async () => ({});
  globalThis.recoveryCalls = 0;
  modelRequest = async () => { recoveryCalls++; return { message: { content: "Done, I edited the file." } }; };
  current = { id: "recovery", mode: "build", messages: [], display: [{ role: "notice", content: "App connected" }], created: Date.now() };
  $("prompt").value = "Update a.py to fix the bug";
`,
  context,
);
await api.sendReal();
assert.equal(context.recoveryCalls, 3);
assert.equal(api.getCurrent().title, "Update a.py to fix the bug");
assert(
  api
    .getCurrent()
    .display.some((m) => /stopped without performing/.test(m.content)),
);
assert(!api.getCurrent().display.some((m) => /Done, I edited/.test(m.content)));
vm.runInContext(
  `
  globalThis.rejectCalls = 0;
  modelRequest = async () => { rejectCalls++; return rejectCalls === 1 ? { message: { content: "", tool_calls: [{ function: { name: "request_edit", arguments: { path: "a.py", content: "new" } } }] } } : { message: { content: "Your edit was rejected. No file was changed." } }; };
  approveEdit = async () => ({ status: "rejected" });
  current = { id: "reject", mode: "build", messages: [], display: [], created: Date.now() };
  $("prompt").value = "Edit a.py";
`,
  context,
);
await api.sendReal();
assert.equal(context.rejectCalls, 2);
assert(
  api
    .getCurrent()
    .messages.some((m) => m.role === "tool" && /rejected/.test(m.content)),
);
console.log(
  "PASS: chat-only completion claims trigger bounded recovery; unperformed changes are not presented as success; rejected edits are never retried.",
);

// Navigation is one reviewed request; every native input still consumes a fresh snapshot.
vm.runInContext(
  `
  access.computerAccess=true; cancelled=false;
  globalThis.navigationEvents=[]; globalThis.navigationReads=0;
  native = async (action,args={}) => {
    navigationEvents.push({action,...args});
    if(action==="computerApps") return {running:[{id:"chrome-fixture",name:"Google Chrome"}]};
    if(action==="computerRead") return {snapshot:"nav-"+(++navigationReads),elements:[]};
    if(action==="computerAction") return {status:"performed"};
    if(action==="computerNavigate") return {status:"navigation_requested"};
    return {};
  };
`,
  context,
);
let navigationReview;
api.setReview(async (title, args, execute) => {
  navigationReview = { title, args, execute };
  return { status: "waiting" };
});
await api.tool(
  {
    name: "computer_navigate",
    args: {
      app: "chrome-fixture",
      url: "https://example.com",
      reason: "Open requested page",
    },
  },
  "build",
);
assert.equal(
  context.navigationEvents.filter((e) => e.action === "computerAction").length,
  0,
);
assert.match(navigationReview.title, /new tab/);
const navResult = await navigationReview.execute();
assert.equal(navResult.status, "navigation_requested");
const inputs = context.navigationEvents.filter(
  (e) => e.action === "computerAction",
);
assert.equal(inputs.length, 0);
const nativeNavigation = context.navigationEvents.find(
  (e) => e.action === "computerNavigate",
);
assert.equal(nativeNavigation.url, "https://example.com/");
assert.equal(nativeNavigation.app, "chrome-fixture");
await assert.rejects(
  api.tool(
    {
      name: "computer_navigate",
      args: { app: "chrome-fixture", url: "file:///etc/passwd" },
    },
    "build",
  ),
  /HTTP/,
);
await assert.rejects(
  api.tool(
    {
      name: "computer_navigate",
      args: { app: "chrome-fixture", url: "https://user:password@example.com" },
    },
    "build",
  ),
  /credentials/,
);
await api.tool(
  {
    name: "computer_navigate",
    args: {
      app: "chrome-fixture",
      url: "https://example.com",
      reason: "fixture",
    },
  },
  "build",
);
const beforeRevocation = context.navigationEvents.length;
vm.runInContext("access.computerAccess=false", context);
await assert.rejects(navigationReview.execute(), /cancelled/);
assert.equal(context.navigationEvents.length, beforeRevocation);
console.log(
  "PASS: browser navigation waits for approval, uses the native Mac URL handoff without address-bar typing, rejects non-web URLs/credentials and cancels on access revocation.",
);

// A browser observation must not turn an actionable laptop request into a handoff.
vm.runInContext(
  `
  globalThis.desktopCalls = 0; globalThis.desktopTools = [];
  const originalToolForDesktopRegression = tool;
  access.computerAccess = true; access.computer = true; access.browser = true;
  project = null; files = []; settings = {...defaults, model:"fixture", streaming:false, rounds:12};
  current = {id:"desktop-recovery",mode:"build",messages:[],display:[],created:Date.now()};
  native = async () => ({});
  const toolReply = (name,args={}) => ({message:{content:"",tool_calls:[{function:{name,arguments:args}}]}});
  const replies = [
    toolReply("computer_read",{app:"browser",reason:"Inspect browser"}),
    {message:{content:"The browser is not on the target website. Next step: the user needs to navigate to example.com."}},
    toolReply("browser_open",{url:"https://example.com",reason:"Read requested website"}),
    toolReply("browser_read"),
    {message:{content:"I opened the website. Done."}},
    toolReply("computer_write_file",{path:"Documents/report.txt",content:"Example Domain",reason:"Save requested report"}),
    toolReply("computer_files",{operation:"read",path:"Documents/report.txt"}),
    {message:{content:"Opened the site and verified the saved report."}},
  ];
  modelRequest = async () => {desktopCalls++; return replies.shift();};
  tool = async (t) => {desktopTools.push(t.name);return {status:t.name==="computer_write_file"?"saved":"performed"};};
  $("prompt").value = "Use my laptop browser to open https://example.com and save a report to Documents/report.txt";
`,
  context,
);
await api.sendReal();
assert.equal(context.desktopCalls, 8);
assert.deepEqual(
  [...context.desktopTools],
  [
    "computer_read",
    "browser_open",
    "browser_read",
    "computer_write_file",
    "computer_files",
  ],
);
assert(
  !api
    .getCurrent()
    .display.some((m) =>
      /user needs to navigate|website. Done/.test(m.content),
    ),
);
assert(
  api
    .getCurrent()
    .display.some((m) => /verified the saved report/.test(m.content)),
);
vm.runInContext(
  `tool=originalToolForDesktopRegression; access.computerAccess=false; access.computer=false; access.browser=false;`,
  context,
);
console.log(
  "PASS: real agent loop continues a laptop navigation request, suppresses premature handoffs, and requires report save and readback.",
);

vm.runInContext(
  `
  connectedApp = null; access.computerAccess = false; access.computer = false; access.browser = false; access.apps = [];
  project = null; busy = false;
  globalThis.grantRequests = [];
  native = async (action, args) => { grantRequests.push({ action, args }); throw Error("Fixture grant failed"); };
  globalThis.changeComputerAccess = setComputerAccess;
`,
  context,
);
await assert.rejects(
  context.changeComputerAccess(true),
  /Fixture grant failed/,
);
assert.equal(vm.runInContext("access.computerAccess", context), false);
assert.equal(nodes.get("computerAccessSwitch").checked, false);
assert.equal(nodes.get("computerAccessSwitch").disabled, false);
vm.runInContext(
  `native = async (action, args) => { grantRequests.push({ action, args }); return { enabled: args.enabled, home: "/fixture-home", accessibility: true }; }`,
  context,
);
await context.changeComputerAccess(true);
assert.equal(
  vm.runInContext(
    "access.computerAccess && access.computer && access.browser",
    context,
  ),
  true,
);
assert.equal(nodes.get("computerAccessSwitch").checked, true);
vm.runInContext('modelCapabilities.set(settings.model, ["vision"])', context);
assert(
  api.allTools("build").some((tool) => tool.name === "computer_screenshot"),
);
for (const name of [
  "computer_apps",
  "computer_files",
  "computer_write_file",
  "computer_command",
  "browser_search",
  "browser_open",
  "computer_read",
])
  assert(
    api.allTools("build").some((tool) => tool.name === name),
    name,
  );
for (const name of [
  "computer_write_file",
  "computer_command",
  "computer_open_app",
  "computer_action",
])
  assert(!api.allTools("ask").some((tool) => tool.name === name), name);
assert(api.extraSystem().includes("No per-app or per-website setup is needed"));
assert.equal(api.persisted().access, undefined);
vm.runInContext(
  `
  busy = true; cancelled = false;
  globalThis.pendingWasCancelled = false;
  approval = { card: elem("div"), resolve: () => { pendingWasCancelled = true; } };
`,
  context,
);
await context.changeComputerAccess(false);
assert.equal(context.pendingWasCancelled, true);
assert.equal(
  vm.runInContext(
    "access.computerAccess || access.computer || access.browser",
    context,
  ),
  false,
);
assert.equal(vm.runInContext("cancelled", context), true);
assert.equal(nodes.get("computerAccessSwitch").checked, false);
assert(!api.allTools("build").some((tool) => tool.name === "computer_files"));
vm.runInContext("busy = false", context);
console.log(
  "PASS: one-switch grant transaction, model tool discovery without a selected project, read-only mode boundaries, no persisted grants and immediate pending-review cancellation on revocation.",
);

// A file/browser/command review has no app ID: it must still render and wait for a real choice.
vm.runInContext(
  "busy = false; cancelled = false; connectedApp = null",
  context,
);
let actionRan = false;
const approved = api.reviewReal(
  "Save fixture report",
  { path: "Documents/report.txt", reason: "Fixture report" },
  async () => {
    actionRan = true;
    return { status: "saved" };
  },
);
const reviewCard = nodes.get("messages").children.at(-1);
assert.equal(actionRan, false);
const approveButton = descendantsForReview(reviewCard).find(
  (node) => node.textContent === "Approve this action",
);
assert(
  approveButton,
  "A file save without an app ID must render its approval button",
);
await approveButton.onclick();
assert.equal((await approved).status, "saved");
assert.equal(actionRan, true);
console.log(
  "PASS: the actual approval renderer handles file reviews without an app ID and does not execute them before approval.",
);
let sensitiveRuns = 0;
const confirmation =
  "Delete the named disposable fixture permanently? It cannot be restored by CyMalika.";
const rejectedConfirmation = api.reviewReal(
  "Fixture confirmation",
  { confirmation },
  async () => {
    sensitiveRuns++;
    return { status: "performed" };
  },
);
const confirmationCard = nodes.get("messages").children.at(-1);
assert(
  descendantsForReview(confirmationCard).some(
    (n) => n.textContent === confirmation,
  ),
);
assert.equal(sensitiveRuns, 0);
await descendantsForReview(confirmationCard)
  .find((n) => n.textContent === "Reject")
  .onclick();
assert.equal((await rejectedConfirmation).status, "rejected");
assert.equal(sensitiveRuns, 0);
const allowedConfirmation = api.reviewReal(
  "Fixture confirmation",
  { confirmation: "Allow the fixture-only action?" },
  async () => {
    sensitiveRuns++;
    return { status: "performed" };
  },
);
const allowedCard = nodes.get("messages").children.at(-1);
assert.equal(sensitiveRuns, 0);
await descendantsForReview(allowedCard)
  .find((n) => n.textContent === "Approve this action")
  .onclick();
assert.equal((await allowedConfirmation).status, "performed");
assert.equal(sensitiveRuns, 1);
await assert.rejects(
  api.reviewReal("Invalid confirmation", { confirmation: 123 }, async () => {
    sensitiveRuns++;
  }),
  /confirmation question/,
);
assert.equal(sensitiveRuns, 1);
console.log(
  "PASS: explicit confirmation text is displayed; rejection performs nothing; approval executes only that action once; malformed questions cannot execute.",
);

function descendantsForReview(node) {
  return [node, ...node.children.flatMap(descendantsForReview)];
}

vm.runInContext(
  "access.computerAccess=true;access.computer=true;access.browser=true;cancelled=false;",
  context,
);
let secretRequest;
api.setNative(async (action, args) => {
  secretRequest = { action, args };
  return { status: "filled", submitted: false };
});
assert(api.allTools("build").some((t) => t.name === "password_fill"));
assert(!api.allTools("ask").some((t) => t.name === "password_fill"));
assert(!api.allTools("plan").some((t) => t.name === "computer_permission"));
await assert.rejects(
  api.tool(
    {
      name: "password_fill",
      args: {
        target: "browser",
        snapshot: "s",
        element: "0",
        password: "never-send",
      },
    },
    "build",
  ),
  /field reference/,
);
const secureResult = await api.tool(
  {
    name: "password_fill",
    args: { target: "browser", snapshot: "s", element: "0", reason: "fixture" },
  },
  "build",
);
assert.equal(secretRequest.action, "fillPassword");
assert.equal(secureResult.status, "filled");
assert(!JSON.stringify(secretRequest.args).includes("never-send"));
let permissionReview;
api.setReview(async (title, args, execute) => {
  permissionReview = { title, args, execute };
  return { status: "waiting" };
});
api.setNative(async (action, args) => {
  secretRequest = { action, args };
  if (action === "computerRead")
    return {
      snapshot: "s",
      elements: [{ id: "2", role: "button", label: "Allow demo feature" }],
    };
  return { status: "performed" };
});
await api.tool(
  {
    name: "computer_read",
    args: { app: "fixture", reason: "Inspect demo permission" },
  },
  "build",
);
secretRequest = null;
await api.tool(
  {
    name: "computer_permission",
    args: {
      app: "fixture",
      snapshot: "s",
      element: "2",
      permission: "Demo feature",
      decision: "allow",
      confirmation: "Allow the demo feature in this fixture?",
      reason: "fixture",
    },
  },
  "build",
);
assert.equal(secretRequest, null);
const permissionResult = await permissionReview.execute();
assert.equal(secretRequest.action, "computerAction");
assert.equal(secretRequest.args.operation, "press");
assert.equal(permissionResult.verified, false);
vm.runInContext(
  "access.computerAccess=false;access.computer=false;access.browser=false;",
  context,
);
console.log(
  "PASS: password entry is Build-only and contains field references rather than values; permission controls wait for explicit review and require result verification.",
);

// Reproduce a question that loops over identical discovery calls, then demand a conclusion.
vm.runInContext(
  `
  access.files = true; imageAttachments = []; attachments = []; cancelled = false; busy = false;
  settings = { ...defaults, model: "fixture", streaming: false, rounds: 12 };
  project = { path: "/fixture", name: "fixture" }; files = ["src/scanner.py"];
  globalThis.loopModelCalls = 0; globalThis.loopSearchCalls = 0; globalThis.summarySeen = false;
  native = async (action) => { if (action === "search") { loopSearchCalls++; return [{path:"src/scanner.py",line:1,text:"def scan():"}]; } return {}; };
  modelRequest = async request => {
    loopModelCalls++;
    if (!request.body.tools && !request.body.format) {
      summarySeen = true;
      return {message:{content:"The search found src/scanner.py, but I did not inspect its callers or run checks. I cannot confirm runtime readiness."}};
    }
    if (request.body.format) return {message:{content:JSON.stringify({action:"search_project",arguments:{query:"scanner"},message:"Let me look at the source files."})}};
    return {message:{content:"Let me look at the source files.",tool_calls:[{function:{name:"search_project",arguments:{query:"scanner"}}}]}};
  };
  current = {id:"loop-question",mode:"build",messages:[],display:[],created:Date.now()};
  $("prompt").value = "Are the scanner tools wired up and working? Do not change files or run commands.";
`,
  context,
);
await api.sendReal();
assert.equal(
  context.loopSearchCalls,
  1,
  "Do not execute the same discovery indefinitely",
);
assert(
  context.summarySeen,
  "An investigation must conclude with an evidence answer",
);
assert(context.loopModelCalls < 12);
assert.equal(
  api
    .getCurrent()
    .display.filter((m) => m.content === "Let me look at the source files.")
    .length,
  1,
);
assert(
  api
    .getCurrent()
    .display.some((m) => /investigation is incomplete/i.test(m.content)),
);

vm.runInContext(
  `
  globalThis.promiseCalls = 0;
  modelRequest = async request => { promiseCalls++; return {message:{content:"Let me investigate the source."}}; };
  current = {id:"promise-question",mode:"ask",messages:[],display:[],created:Date.now()};
  $("prompt").value = "Is the scanner connected?";
`,
  context,
);
await api.sendReal();
assert.equal(context.promiseCalls, 3);
assert(
  api
    .getCurrent()
    .display.some((m) =>
      /could not complete this investigation/.test(m.content),
    ),
);
console.log(
  "PASS: repeated discovery is bounded, compatibility recovery uses the same model, duplicate progress is hidden, and questions conclude with evidence or a clear unresolved result.",
);

// Large sources are available as real bounded ranges rather than repeated size errors.
vm.runInContext(
  `native=async()=>({path:"large.py",hash:"full-file-hash",content:Array.from({length:500},(_,i)=>"line "+(i+1)+" "+"x".repeat(100)).join("\\n")});`,
  context,
);
const range = await api.coreTool(
  { name: "read_file", args: { path: "large.py" } },
  "ask",
);
assert.equal(range.partial, true);
assert.equal(range.start_line, 1);
assert(range.end_line > 300);
assert.equal(range.next_line, range.end_line + 1);
const nextRange = await api.coreTool(
  {
    name: "read_file",
    args: { path: "large.py", start_line: range.next_line, line_count: 100 },
  },
  "ask",
);
assert(nextRange.content.startsWith(`line ${range.next_line} `));
assert.equal(nextRange.end_line, Math.min(500, range.end_line + 100));
assert.equal(nextRange.hash, "full-file-hash");
console.log(
  "PASS: real file tool returns correct bounded ranges and full-file revision hashes for large sources.",
);

// Recovery must turn repeated reads into a verified action, without replaying the reads.
vm.runInContext(
  `
  cancelled=false;busy=false;access.files=true;imageAttachments=[];attachments=[];
  settings={...defaults,model:"same-model",streaming:false,rounds:10};
  project={path:"/fixture",name:"fixture"};files=["src/app.py"];
  globalThis.progressRequests=0;globalThis.actualReads=0;globalThis.actualChecks=0;globalThis.focusSeen=false;
  native=async action=>{if(action==="readFile"){actualReads++;return {path:"src/app.py",content:"def check(): return False",hash:"original"};}return {};};
  approveCommand=async args=>{actualChecks++;taskCommands++;return {exit_code:0,output:"2 checks passed"};};
  modelRequest=async request=>{
    progressRequests++;
    if(progressRequests<=3)return {message:{content:"",tool_calls:[{function:{name:"read_file",arguments:{path:"src/app.py"}}}]}};
    const format=request.body.format;
    if(request.body.tools && !request.body.tools.some(x=>x.function.name==="read_file"))focusSeen=true;
    if(progressRequests===4 && format)throw Error("Repetition must preserve native tool calling");
    if(progressRequests===4)return {message:{tool_calls:[{function:{name:"request_command",arguments:{command:"python3 -m unittest",reason:"Validate the inspected behavior"}}}]}};
    return {message:{content:"The requested validation finished: the actual command returned two passing checks."}};
  };
  current={id:"progress",mode:"build",messages:[],display:[],created:Date.now()};
  $("prompt").value="Inspect the implementation and run the existing checks.";
`,
  context,
);
await api.sendReal();
assert.equal(context.actualReads, 1, "Repeated reads must not execute again");
assert.equal(
  context.actualChecks,
  1,
  "Recovery should reach the requested validation",
);
assert(context.focusSeen, "Recovery must offer a concrete different next step");
assert(!api.getCurrent().display.some((m) => m.role === "error"));
assert(
  api
    .getCurrent()
    .display.some((m) => m.content.includes("two passing checks")),
);

// Unique exploration also needs to reach the requested verification, not wander forever.
vm.runInContext(
  `
  settings={...defaults,model:"same-model",streaming:false,rounds:8};
  globalThis.uniqueRounds=0;globalThis.uniqueReads=0;globalThis.uniqueChecks=0;
  native=async action=>{if(action==="readFile"){uniqueReads++;return {content:"source "+uniqueReads,hash:"h"+uniqueReads};}return {};};
  approveCommand=async()=>{uniqueChecks++;taskCommands++;return {exit_code:0,output:"All checks passed"};};
  modelRequest=async request=>{
    uniqueRounds++;
    if(uniqueRounds===1)return {message:{tool_calls:Array.from({length:6},(_,i)=>({function:{name:"read_file",arguments:{path:"src/module"+i+".py"}}}))}};
    if(uniqueRounds===2){if(request.body.tools.some(x=>x.function.name==="read_file"))throw Error("Exploration not bounded");return {message:{tool_calls:[{function:{name:"request_command",arguments:{command:"python checks.py",reason:"Run verification"}}}]}};}
    return {message:{content:"The actual verification command passed."}};
  };
  current={id:"unique-discovery",mode:"build",messages:[],display:[],created:Date.now()};$("prompt").value="Inspect the modules and run the existing checks.";
`,
  context,
);
await api.sendReal();
assert.equal(context.uniqueReads, 6);
assert.equal(context.uniqueChecks, 1);
assert.equal(context.uniqueRounds, 3);
vm.runInContext(
  `
  globalThis.falseClaimCalls=0;
  modelRequest=async request=>{falseClaimCalls++;return {message:{content:request.body.format?JSON.stringify({action:"finish",message:"All checks passed."}):"All checks passed."}};};
  current={id:"false-verification",mode:"build",messages:[],display:[],created:Date.now()};$("prompt").value="Run the existing tests and verify readiness.";
`,
  context,
);
await api.sendReal();
assert(context.falseClaimCalls <= 4);
assert(
  api
    .getCurrent()
    .display.some((m) => m.content.includes("verification has not run")),
);
assert(
  !api
    .getCurrent()
    .display.some(
      (m) => m.role === "assistant" && m.content.includes("All checks passed"),
    ),
);
console.log(
  "PASS: bounded unique exploration reaches validation, and source-only/unsupported claims cannot satisfy a fresh verification request.",
);

// A configuration blocker plus repeated inspection should lead to an accurate handoff.
vm.runInContext(
  `
  globalThis.blockerRequests=0;globalThis.blockerChecks=0;globalThis.blockerReads=0;
  settings={...defaults,model:"same-model",streaming:false,rounds:12};
  native=async action=>{if(action==="readFile"){blockerReads++;return {path:"src/app.py",content:"def check(): return False",hash:"same"};}return {};};
  approveCommand=async()=>{blockerChecks++;taskCommands++;return {exit_code:2,output:JSON.stringify({state:"not_configured",missing_configuration:["DATABASE_URL","MANIFEST_PATH"],workers_started:false})};};
  modelRequest=async request=>{
    blockerRequests++;
    const format=request.body.format;
    if(!request.body.tools && !format)return {message:{content:"The local check is blocked by DATABASE_URL and MANIFEST_PATH. No live deployment was verified. Which deployment and existing configuration paths should be used?"}};
    if(blockerRequests===4)return {message:{tool_calls:[{function:{name:"request_command",arguments:{command:"python check.py",reason:"Check readiness"}}}]}};
    if(format)return {message:{content:JSON.stringify({action:"read_file",arguments:{path:"src/app.py"}})}};
    return {message:{tool_calls:[{function:{name:"read_file",arguments:{path:"src/app.py"}}}]}};
  };
  current={id:"configuration-blocker",mode:"build",messages:[],display:[],created:Date.now()};
  $("prompt").value="Check readiness and finish setup.";
`,
  context,
);
await api.sendReal();
assert.equal(context.blockerChecks, 1);
assert.equal(context.blockerReads, 1);
assert(context.blockerRequests < 12);
assert(
  api
    .getCurrent()
    .display.some((m) => m.content.includes("No live deployment was verified")),
);
assert(!api.getCurrent().display.some((m) => m.role === "error"));
console.log(
  "PASS: actual loop concludes from a verified configuration blocker rather than rereading indefinitely or inventing production readiness.",
);

// Stop/new task must isolate late model replies from the current conversation.
vm.runInContext(
  `
  settings={...defaults,model:"same-model",streaming:false,rounds:3};
  globalThis.staleReads=0;
  native=async action=>{if(action==="readFile")staleReads++;return {};};
  current={id:"old-task",mode:"ask",messages:[],display:[],created:Date.now()};
  modelRequest=()=>new Promise(resolve=>globalThis.resolveOld=resolve);
  $("prompt").value="Explain this folder.";
`,
  context,
);
const oldTask = api.sendReal();
vm.runInContext(
  `stop(); current={id:"new-task",mode:"ask",messages:[],display:[],created:Date.now()}; modelRequest=async()=>({message:{content:"New task answer."}}); $("prompt").value="Hello.";`,
  context,
);
await api.sendReal();
context.resolveOld({
  message: {
    content: "",
    tool_calls: [
      { function: { name: "read_file", arguments: { path: "old.py" } } },
    ],
  },
});
await oldTask;
assert.equal(
  context.staleReads,
  0,
  "Stopped task must not execute late tool calls",
);
assert.equal(api.getCurrent().id, "new-task");
assert(!api.getCurrent().display.some((m) => m.content.includes("old.py")));
console.log(
  "PASS: actual agent loop avoids duplicate reads, reaches a verification command, and isolates late replies after Stop/new task.",
);

// A malformed text action must be corrected inside the task, not escape to the fatal handler.
vm.runInContext(
  `
  access.files = true; imageAttachments = []; attachments = []; cancelled = false; busy = false;
  settings = {...defaults, model:"existing-fixture-model", protocol:"text", streaming:false, rounds:3};
  project = {path:"/fixture", name:"fixture"}; files=["src/scanner.py"];
  globalThis.repairCalls=0; globalThis.repairReads=0; globalThis.repairModels=[];
  native = async action => { if(action==="readFile") { repairReads++; return {path:"src/scanner.py",content:"def scan(): return []",hash:"fixture-hash"}; } return {}; };
  modelRequest = async request => {
    repairModels.push(request.body.model); repairCalls++;
    if(repairCalls===1) return {message:{content:'{"response":"Let me read the file"}'}};
    if(repairCalls===2) return {message:{content:'{"action":"read_file","arguments":{"path":"src/scanner.py"}}'}};
    return {message:{content:'{"action":"finish","message":"The inspected file defines scan and returns an empty list."}'}};
  };
  current={id:"repair",mode:"ask",messages:[],display:[],created:Date.now()};
  $("prompt").value="Read src/scanner.py and explain its behavior.";
`,
  context,
);
await api.sendReal();
assert.equal(context.repairReads, 1);
assert.equal(context.repairCalls, 3);
assert(context.repairModels.every((x) => x === "existing-fixture-model"));
assert(!api.getCurrent().display.some((x) => x.role === "error"));
assert(
  api.getCurrent().display.some((x) => x.content.includes("defines scan")),
);

// Exhaustion remains bounded and returns an honest outcome without executing malformed actions.
vm.runInContext(
  `
  globalThis.badCalls=0; globalThis.badReads=0;
  settings.rounds=2;
  native=async action=>{if(action==="readFile")badReads++;return {};};
  modelRequest=async request=>{badCalls++;return {message:{content:request.body.format?'{"response":"not an action"}':'The task is incomplete because tool-call formatting could not be repaired.'}};};
  current={id:"bad-format",mode:"ask",messages:[],display:[],created:Date.now()};
  $("prompt").value="Read src/scanner.py.";
`,
  context,
);
await api.sendReal();
assert.equal(context.badCalls, 5);
assert.equal(context.badReads, 0);
assert(!api.getCurrent().display.some((x) => x.role === "error"));
assert(
  api
    .getCurrent()
    .display.some((x) => x.content.includes("task is incomplete")),
);
console.log(
  "PASS: malformed tool responses recover using the same model, execute a valid read once, and conclude honestly after bounded correction failures.",
);

vm.runInContext(
  `
  globalThis.coffeeCalls = [];
  native = async (action, args) => { coffeeCalls.push({action,args}); if (action === "setCoffee") return {enabled:args.enabled}; return {enabled:false}; };
  settings.coffeeColour = 0;
`,
  context,
);
await vm.runInContext("initCoffee()", context);
assert.equal(vm.runInContext("coffeeEnabled", context), false);
vm.runInContext('$("coffeeSwitch").checked = true', context);
await vm.runInContext("toggleCoffee()", context);
assert.equal(vm.runInContext("coffeeEnabled", context), true);
vm.runInContext("chooseCoffeeColour(2)", context);
assert.equal(vm.runInContext("settings.coffeeColour", context), 2);
vm.runInContext('$("coffeePrevious").onclick()', context);
assert.equal(vm.runInContext("settings.coffeeColour", context), 1);
vm.runInContext("chooseCoffeeColour(-1)", context);
assert.equal(vm.runInContext("settings.coffeeColour", context), 5);
assert.equal(vm.runInContext("persisted().settings.coffeeColour", context), 5);
assert.equal(
  vm.runInContext("persisted().settings.coffeeEnabled", context),
  undefined,
);
vm.runInContext('$("coffeeSwitch").checked = false', context);
await vm.runInContext("toggleCoffee()", context);
assert.equal(vm.runInContext("coffeeEnabled", context), false);
vm.runInContext(
  'native = async () => { throw Error("sleep service unavailable"); }; $("coffeeSwitch").checked = true;',
  context,
);
const previousConsole = context.console;
context.console = { ...console, error() {} };
await vm.runInContext("toggleCoffee()", context);
context.console = previousConsole;
assert.equal(vm.runInContext("coffeeEnabled", context), false);
assert.equal(vm.runInContext('$("coffeeSwitch").checked', context), false);
console.log(
  "PASS: Coffee confirms native state, reverses colours, remembers colour only and rolls back failed keep-awake requests.",
);

vm.runInContext(
  `
  globalThis.keyboardSends = 0;
  globalThis.actualSendBeforeKeyboardTest = send;
  send = () => { keyboardSends++; };
  busy = false;
  globalThis.enterEvent = (extra={}) => ({key:"Enter",keyCode:13,preventDefault(){this.prevented=true},stopPropagation(){},...extra});
  handleComposerKey(enterEvent());
  handleComposerKey(enterEvent({shiftKey:true}));
  handleComposerKey(enterEvent({isComposing:true}));
  handleComposerKey(enterEvent({keyCode:229}));
  handleComposerKey(enterEvent({altKey:true}));
`,
  context,
);
assert.equal(context.keyboardSends, 1);
vm.runInContext(
  "handleComposerKey(enterEvent({metaKey:true})); busy=true; handleComposerKey(enterEvent()); busy=false; send=actualSendBeforeKeyboardTest;",
  context,
);
assert.equal(context.keyboardSends, 2);
vm.runInContext("chooseCoffeeColour(2);", context);
assert.equal(doc.body.dataset.appColour, "red");
assert.equal(vm.runInContext("coffeeEnabled", context), false);

vm.runInContext(
  `
  files = ["src/a.py","src/b.ts","docs/README.md"];
  project = {path:"/explorer-fixture",name:"Explorer"};
  $("fileFilter").value = "";
  expandedFolders.clear(); openFileTabs.clear(); filePreview=null;
  globalThis.explorerReads = [];
  globalThis.sourceFixture = {"src/a.py":"def add(a, b):\\n    return a + b\\n", "src/b.ts":"export const n = 3;\\n", "docs/README.md":"# Project\\n"};
  native = async (action,args) => { if(action === "readFile") { explorerReads.push(args.path); return {path:args.path,content:sourceFixture[args.path],hash:"original-hash"}; } return {}; };
  renderFiles();
`,
  context,
);
assert.equal(
  nodes.get("files").children.length,
  2,
  "Root folders are grouped, not flat paths",
);
vm.runInContext('expandedFolders.add("src"); renderFiles();', context);
assert.equal(nodes.get("files").children.length, 4);
vm.runInContext('$("fileFilter").value="a.py"; renderFiles();', context);
assert.equal(
  nodes.get("files").children.length,
  2,
  "Search reveals matching ancestors",
);
await vm.runInContext('preview("src/a.py")', context);
assert.equal(vm.runInContext("filePreview.path", context), "src/a.py");
assert.equal(nodes.get("editorLines").textContent, "1\n2\n3");
vm.runInContext(
  '$("editFileToggle").onclick(); $("fileContent").value="draft a"; $("fileContent").oninput();',
  context,
);
await vm.runInContext('preview("src/b.ts")', context);
await vm.runInContext('preview("src/a.py")', context);
assert.equal(nodes.get("fileContent").value, "draft a");
assert.equal(vm.runInContext("openFileTabs.size", context), 2);
assert.equal(
  context.explorerReads.filter((p) => p === "src/a.py").length,
  1,
  "A draft must not be overwritten by a fresh read",
);
assert.equal(
  context.sourceFixture["src/a.py"],
  "def add(a, b):\n    return a + b\n",
);
assert.equal(vm.runInContext("hasFileDrafts()", context), true);
vm.runInContext('$("discardFileEdits").onclick();', context);
assert.equal(vm.runInContext("hasFileDrafts()", context), false);
vm.runInContext("resizeExplorer(10000);", context);
assert.equal(vm.runInContext("settings.explorerWidth", context), 480);
vm.runInContext("resizeExplorer(1);", context);
assert.equal(vm.runInContext("settings.explorerWidth", context), 220);
console.log(
  "PASS: Enter sends, Shift+Enter and IME do not; global palette works while Coffee is off; explorer groups folders, searches ancestors and preserves tab drafts without writing files.",
);

vm.runInContext('resizeExplorer(300); $("widenExplorer").onclick();', context);
assert.equal(vm.runInContext("settings.explorerWidth", context), 420);
vm.runInContext('$("widenExplorer").onclick();', context);
assert.equal(vm.runInContext("settings.explorerWidth", context), 300);
console.log(
  "PASS: Explorer can also widen/compact with one accessible button.",
);

vm.runInContext(
  `
  globalThis.savedSipTimeout = setTimeout; globalThis.savedSipClear = clearTimeout;
  globalThis.sipCallbacks = []; globalThis.sipNativeCalls = [];
  setTimeout = (fn,ms) => { sipCallbacks.push({fn,ms}); return sipCallbacks.length; };
  clearTimeout = () => {};
  native = async (action,args) => { sipNativeCalls.push({action,args}); return {enabled:args?.enabled === true}; };
  coffeeEnabled = false; dismissCoffeeSip();
  $("coffeeSwitch").checked = true;
`,
  context,
);
await vm.runInContext("toggleCoffee()", context);
assert.equal(vm.runInContext("coffeeSipVisible", context), true);
assert.equal(context.sipCallbacks.at(-1).ms, 5500);
context.sipCallbacks.at(-1).fn();
assert.equal(vm.runInContext("coffeeSipVisible", context), false);
assert.equal(vm.runInContext("coffeeEnabled", context), true);
assert.equal(
  context.sipNativeCalls.length,
  1,
  "Dismissing the animation must not disable keep-awake",
);
await vm.runInContext(
  '$("coffeeSwitch").checked=false; toggleCoffee()',
  context,
);
await vm.runInContext(
  '$("coffeeSwitch").checked=true; toggleCoffee()',
  context,
);
const staleSip = context.sipCallbacks.at(-1).fn;
await vm.runInContext(
  '$("coffeeSwitch").checked=false; toggleCoffee()',
  context,
);
await vm.runInContext(
  '$("coffeeSwitch").checked=true; toggleCoffee()',
  context,
);
staleSip();
assert.equal(
  vm.runInContext("coffeeSipVisible", context),
  true,
  "A stale timer must not dismiss a newer sip",
);
context.sipCallbacks.at(-1).fn();
assert.equal(vm.runInContext("coffeeEnabled", context), true);
vm.runInContext(
  "window.matchMedia = () => ({matches:true}); playCoffeeSip();",
  context,
);
assert.equal(context.sipCallbacks.at(-1).ms, 900);
await vm.runInContext(
  '$("coffeeSwitch").checked=false; toggleCoffee()',
  context,
);
assert.equal(vm.runInContext("coffeeSipVisible", context), false);
vm.runInContext(
  "setTimeout=savedSipTimeout; clearTimeout=savedSipClear; delete window.matchMedia;",
  context,
);
console.log(
  "PASS: Coffee sip dismisses automatically, preserves keep-awake, ignores stale timers, cancels on off and respects reduced motion.",
);

vm.runInContext(`settings.assistantName = "Nova"; paintIdentity();`, context);
assert.equal(vm.runInContext("assistantName()", context), "Nova");
assert.equal(doc.getElementById("assistantBrand").textContent, "Nova");
vm.runInContext(
  `settings.assistantName = "<img src=x>"; paintIdentity();`,
  context,
);
assert.equal(
  doc.getElementById("assistantBrand").textContent,
  "<img src=x>",
  "Names remain text rather than HTML",
);
vm.runInContext(`settings.assistantName = "Nova\\nInjected";`, context);
assert.equal(vm.runInContext("assistantName()", context), "CyMalika");
vm.runInContext(
  `settings.assistantName = "Nova"; settings.apiKey="session-key"; settings.theme="hacker";`,
  context,
);
assert.equal(
  vm.runInContext("connectionSettings(settings).apiKey", context),
  undefined,
);
assert.equal(
  vm.runInContext("connectionSettings(settings).assistantName", context),
  undefined,
);
assert.equal(
  vm.runInContext("connectionSettings(settings).theme", context),
  undefined,
);
assert.equal(JSON.stringify(api.persisted()).includes("session-key"), false);
console.log(
  "PASS: custom assistant names render as text, reject control characters, and stay independent of model profiles and session-only keys.",
);
vm.runInContext(
  `
 busy=false;settings.provider='openai';settings.endpoint='https://first.example/v1';settings.apiKey='first-session-key';settings.assistantName='Nova';settings.theme='hacker';settings.instructions='Keep my conventions';
 native=async (action,args)=> action==='request'?{data:[{id:'fixture-model'}]}:true;
`,
  context,
);
await vm.runInContext(
  `useConnection({id:'second',name:'Second model',settings:{provider:'openai',endpoint:'https://second.example/v1',model:'fixture-model',assistantName:'Wrong name',theme:'light',apiKey:'must-never-use'}})`,
  context,
);
assert.equal(
  vm.runInContext("settings.apiKey", context),
  "",
  "The old endpoint key must not cross to another provider endpoint",
);
assert.equal(vm.runInContext("settings.assistantName", context), "Nova");
assert.equal(vm.runInContext("settings.theme", context), "hacker");
assert.equal(
  vm.runInContext("settings.instructions", context),
  "Keep my conventions",
);
await vm.runInContext(
  `useConnection({id:'first',name:'First model',settings:{provider:'openai',endpoint:'https://first.example/v1',model:'fixture-model'}})`,
  context,
);
assert.equal(
  vm.runInContext("settings.apiKey", context),
  "first-session-key",
  "Returning to the same endpoint can reuse its session-only key",
);
assert.equal(
  JSON.stringify(api.persisted()).includes("first-session-key"),
  false,
);
console.log(
  "PASS: actual saved-connection switching preserves identity/theme/instructions, isolates endpoint keys and reuses them only in session.",
);

// A replaced credential must survive leaving and returning to a saved profile.
await vm.runInContext(
  `(async () => {
  settings.apiKey='replacement-key';
  await rememberCredential();
  await useConnection({id:'second',name:'Second',settings:{provider:'openai',endpoint:'https://second.example/v1',model:'fixture-model'}});
  await useConnection({id:'first',name:'First',settings:{provider:'openai',endpoint:'https://first.example/v1',model:'fixture-model'}});
})()`,
  context,
);
assert.equal(vm.runInContext("settings.apiKey", context), "replacement-key");
await vm.runInContext(
  `(async () => { settings.apiKey=''; await rememberCredential(); })()`,
  context,
);
assert.equal(
  vm.runInContext("connectionKeys.has(connectionKey(settings))", context),
  false,
);
assert.equal(
  JSON.stringify(api.persisted()).includes("replacement-key"),
  false,
);
console.log(
  "PASS: replacing and forgetting credentials updates saved-profile session caches without persisting secrets in state.",
);

vm.runInContext(
  `
  access.files=true;cancelled=false;busy=false;imageAttachments=[];attachments=[];
  settings={...defaults,model:"abyss-fixture",streaming:false,rounds:12};
  project={path:"/fixture",name:"fixture"};files=["README.md"];
  globalThis.docReads=0;globalThis.docSummary=false;
  native=async action=>{if(action==="readFile"){docReads++;return {path:"README.md",content:"This project manages tasks.",hash:"docs"};}return {};};
  modelRequest=async request=>{
    if(!request.body.tools && !request.body.format){docSummary=true;return {message:{content:"According to README.md, this project manages tasks. Runtime behavior was not tested."}};}
    return {message:{content:"",tool_calls:[{function:{name:"read_file",arguments:{path:"README.md"}}}]}};
  };
  current={id:"docs-recovery",mode:"ask",messages:[],display:[],created:Date.now()};
  $("prompt").value="Read the project documentation and explain its capabilities.";
`,
  context,
);
await api.sendReal();
assert.equal(context.docReads, 1);
assert.equal(context.docSummary, true);
assert(
  api
    .getCurrent()
    .display.some((m) => /this project manages tasks/.test(m.content)),
);
assert(
  !api
    .getCurrent()
    .display.some((m) => /read 0|investigation is incomplete/i.test(m.content)),
);
console.log(
  "PASS: read-only documentation loops conclude from successful reads without false zero-file failures.",
);

vm.runInContext(
  `
  access.files=true;cancelled=false;busy=false;imageAttachments=[];attachments=[];
  settings={...defaults,model:"repair-fixture",protocol:"text",streaming:false,rounds:12};
  project={path:"/fixture",name:"fixture"};files=["src/a.py"];
  globalThis.repairedReads=0;globalThis.repairTurns=0;
  native=async action=>{if(action==="readFile"){repairedReads++;return {content:"value = "+repairedReads,hash:"h"+repairedReads};}return {};};
  modelRequest=async request=>{
    repairTurns++;
    if(repairTurns<=8)return {message:{content:JSON.stringify(repairTurns%2
      ? {action:"read_file",arguments:null}
      : {action:"read_file",arguments:{path:"src/file"+repairTurns+".py"}})}};
    return {message:{content:JSON.stringify({action:"finish",message:"Inspected four distinct files successfully."})}};
  };
  current={id:"consecutive-repair",mode:"build",messages:[],display:[],created:Date.now()};
  $("prompt").value="Inspect the project files and explain them without edits or commands.";
`,
  context,
);
await api.sendReal();
assert.equal(
  context.repairedReads,
  4,
  "Successful actions reset consecutive format-failure count",
);
assert(
  api
    .getCurrent()
    .display.some((m) => /Inspected four distinct/.test(m.content)),
);
assert(
  !api
    .getCurrent()
    .display.some((m) => /could not produce a usable tool/.test(m.content)),
);
console.log(
  "PASS: separated format failures do not exhaust recovery after successful actions.",
);

// Session Full access follows the actual edit/command paths without review cards.
vm.runInContext(
  `
  reviewAction=actualReviewForTest; approveEdit=actualEditForTest; approveCommand=actualCommandForTest; cancelled=false; busy=false; approval=null;
  current={id:"full-access",mode:"build",messages:[],display:[],created:Date.now()};
  project=null; access.computerAccess=true; computerSession={enabled:true,home:"/fixture"};
  globalThis.fullCalls=[];
  native=async (name,args)=>{
    fullCalls.push(name);
    if(name==="prepareWrite")return {id:"full-write",path:args.path,before:"old",after:args.content,hash:"fixture",exists:true};
    if(name==="applyWrite")return {status:"saved",path:"fixture.txt"};
    if(name==="prepareCommand")return {id:"full-command",command:args.command,cwd:"/fixture"};
    if(name==="executeCommand")return {exit_code:0,output:"verified fixture"};
    if(name==="undo")return {status:"restored"};
    throw Error("Unexpected Full access native call: "+name);
  };
`,
  context,
);
const automaticEdit = await vm.runInContext(
  'approveEdit({path:"fixture.txt",content:"new",expected_hash:"fixture",reason:"Fixture edit"})',
  context,
);
assert.equal(automaticEdit.status, "saved");
const automaticCommand = await vm.runInContext(
  'approveCommand({command:"python3 check_fixture.py",reason:"Fixture check",confirmation:"May I run this check?"})',
  context,
);
assert.equal(automaticCommand.exit_code, 0);
assert(
  context.fullCalls.includes("applyWrite") &&
    context.fullCalls.includes("executeCommand"),
);
assert.equal(vm.runInContext("approval", context), null);
assert(
  descendantsForReview(nodes.get("messages")).some(
    (n) => n.textContent === "↶ Undo this save",
  ),
);
let routineCalls = 0;
await api.reviewReal(
  "Perform one computer action",
  { operation: "press" },
  async () => {
    routineCalls++;
    return { status: "performed" };
  },
);
assert.equal(routineCalls, 1);
const fullComputerCommand = await api.reviewReal(
  "Run a command?",
  { command: "echo fixture", confirmation: "Allow this command?" },
  async () => {
    routineCalls++;
    return { exit_code: 0, output: "fixture" };
  },
);
assert.equal(fullComputerCommand.exit_code, 0);
assert.equal(routineCalls, 2);
let sensitiveCalls = 0;
const stillReviewed = api.reviewReal(
  "Perform one computer action",
  { confirmation: "Allow the named sensitive fixture action?" },
  async () => {
    sensitiveCalls++;
    return { status: "performed" };
  },
);
assert.equal((await stillReviewed).status, "performed");
assert.equal(sensitiveCalls, 1);
vm.runInContext("access.computerAccess=false;computerSession=null;", context);
const offCommand = vm.runInContext(
  'approveCommand({command:"python3 check_fixture.py",reason:"Fixture check"})',
  context,
);
await new Promise((resolve) => setImmediate(resolve));
const runsBefore = context.fullCalls.filter(
  (n) => n === "executeCommand",
).length;
await descendantsForReview(nodes.get("messages").children.at(-1))
  .find((n) => n.textContent === "Reject")
  .onclick();
assert.equal((await offCommand).status, "rejected");
assert.equal(
  context.fullCalls.filter((n) => n === "executeCommand").length,
  runsBefore,
);
// A prepared command cannot execute after revocation or Stop while preparation awaited.
vm.runInContext(
  `
  access.computerAccess=true;computerSession={enabled:true};cancelled=false;
  native=async (name,args)=>{
    if(name==="prepareCommand")return new Promise(resolve=>globalThis.finishPreparation=resolve);
    if(name==="executeCommand")throw Error("Revoked command executed");
  };
  globalThis.preparingCommand=approveCommand({command:"python3 check_fixture.py"});
  access.computerAccess=false;computerSession=null;cancelled=true;taskEpoch++;
  finishPreparation({id:"revoked",command:"python3 check_fixture.py",cwd:"/fixture"});
`,
  context,
);
assert.match((await context.preparingCommand).error, /Stopped/);
assert.equal(api.persisted().access, undefined);
console.log(
  "PASS: Full access edits and commands execute without approval, retain undo/output, sensitive confirmation fields also execute under the trusted grant, off restores command review, and revocation prevents prepared execution.",
);
vm.runInContext(
  `
  cancelled=false;busy=false;access.computerAccess=false;computerSession=null;computerBaseCapabilities=null;
  access.files=false;access.edits=false;access.commands=false;access.git=false;
  native=async (name,args)=>({enabled:args.enabled,home:"/fixture"});
`,
  context,
);
await context.changeComputerAccess(true);
assert.equal(
  vm.runInContext(
    "access.files && access.edits && access.commands && access.git",
    context,
  ),
  true,
);
await context.changeComputerAccess(true);
await context.changeComputerAccess(false);
assert.equal(
  vm.runInContext(
    "access.files || access.edits || access.commands || access.git",
    context,
  ),
  false,
);
console.log(
  "PASS: Full access enables file/edit/command capabilities and restores prior disabled capabilities, including repeated on requests.",
);
// Granting access while busy resumes a waiting command only once, even if the grant is requested twice.
vm.runInContext(
  `
  current={id:"grant-pending",mode:"build",messages:[],display:[],created:Date.now()};
  access.computerAccess=false;computerSession=null;computerBaseCapabilities=null;
  busy=true;cancelled=false;globalThis.resumedExecutions=0;
  native=async(name,args)=>{
    if(name==="setComputerAccess")return {enabled:args.enabled,home:"/fixture"};
    if(name==="prepareCommand")return {id:"pending-once",command:args.command,cwd:"/fixture"};
    if(name==="executeCommand"){resumedExecutions++;return new Promise(resolve=>globalThis.finishResumedCommand=resolve);}
    throw Error("Unexpected pending-command call: "+name);
  };
  globalThis.pendingOnce=approveCommand({command:"echo once",confirmation:"Allow this command?"});
`,
  context,
);
await new Promise((resolve) => setImmediate(resolve));
assert.equal(context.resumedExecutions, 0);
await context.changeComputerAccess(true);
await context.changeComputerAccess(true);
assert.equal(context.resumedExecutions, 1);
context.finishResumedCommand({ exit_code: 0, output: "once" });
assert.equal((await context.pendingOnce).exit_code, 0);
assert.equal(vm.runInContext("approval", context), null);
assert.equal(nodes.get("computerAccessSwitch").checked, true);
assert.match(nodes.get("computerAccessLabel").textContent, /Full access/);
console.log(
  "PASS: enabling Full access during a task continues its pending command exactly once, with switch and native grant in agreement.",
);
// Small context + Full access must not stop on schema overhead or the old 12-round ceiling.
vm.runInContext(
  `
  cancelled=false;busy=false;approval=null;tool=originalToolForDesktopRegression;
  access.files=true;access.edits=true;access.commands=true;access.git=true;
  access.computerAccess=true;access.computer=true;access.browser=true;computerSession={enabled:true,home:"/fixture"};
  settings={...defaults,model:"context-fixture",streaming:false,context:4096,rounds:0};
  project={path:"/fixture",name:"fixture"};files=Array.from({length:1600},(_,i)=>"src/module-"+i+".py");attachments=[];imageAttachments=[];
  globalThis.contextReads=0;globalThis.selectedCatalog=false;globalThis.contextRequests=0;
  native=async(name,args)=>{if(name==="readFile"){contextReads++;return {path:args.path,content:"module "+args.path+" ".repeat(4000),hash:"hash-"+contextReads};}return {};};
  modelRequest=async request=>{
    contextRequests++;
    const offered=request.body.tools?.map(t=>t.function.name)||[];
    if(!selectedCatalog && offered.includes("cymalika_tools")){selectedCatalog=true;return {message:{tool_calls:[{function:{name:"cymalika_tools",arguments:{names:["read_file"]}}}]}};}
    if(contextReads<14)return {message:{tool_calls:[{function:{name:"read_file",arguments:{path:"src/module-"+contextReads+".py"}}}]}};
    return {message:{content:"I inspected fourteen distinct modules and can now explain the project from those reads."}};
  };
  current={id:"adaptive-context",mode:"build",messages:[],display:[],created:Date.now()};
  $("prompt").value="Read the project modules and explain their documented structure.";
`,
  context,
);
await api.sendReal();
assert.equal(context.contextReads, 14);
assert(context.contextRequests > 12);
assert(context.selectedCatalog);
assert(
  api.getCurrent().display.some((m) => /fourteen distinct/.test(m.content)),
);
assert(
  !api
    .getCurrent()
    .display.some((m) => /too little room|Context in Settings/.test(m.content)),
);
assert(
  api
    .getCurrent()
    .messages.filter((m) => m.role === "tool" && m.name === "read_file")
    .length === 14,
);
console.log(
  "PASS: actual Full access agent at 4K dynamically selects tools, preserves all fourteen reads and finishes beyond twelve rounds without a context-overhead failure.",
);
vm.runInContext(
  `
  cancelled=false;busy=false;approval=null;access.computerAccess=false;access.computer=false;access.browser=false;computerSession=null;
  settings={...defaults,model:"provider-context-fixture",streaming:false,context:8192,rounds:0};
  project={path:"/fixture",name:"fixture"};files=["README.md"];attachments=[];imageAttachments=[];
  globalThis.providerRetries=0;
  native=async(name,args)=> name==="readFile" ? {path:args.path,content:"Fixture documentation for this project",hash:"readme-hash"}:{};
  modelRequest=async request=>{
    providerRetries++;
    if(providerRetries===1)throw Error("maximum context length exceeded");
    if(request.body.options.num_ctx!==4096)throw Error("Provider context was not reduced");
    if(providerRetries===2)return {message:{tool_calls:[{function:{name:"read_file",arguments:{path:"README.md"}}}]}};
    return {message:{content:"The README documents the fixture project. This answer is based on that documentation only."}};
  };
  current={id:"provider-context",mode:"ask",messages:[],display:[],created:Date.now()};
  $("prompt").value="Read README.md and summarize its documented contents.";
`,
  context,
);
await api.sendReal();
assert.equal(context.providerRetries, 3);
assert.equal(vm.runInContext("settings.context", context), 8192);
assert(
  api
    .getCurrent()
    .messages.some((m) => m.role === "tool" && m.name === "read_file"),
);
assert(
  api.getCurrent().display.some((m) => /README documents/.test(m.content)),
);
console.log(
  "PASS: provider context rejection shrinks and retries the same task, completes the read, and preserves the user's configured capacity.",
);
vm.runInContext(
  `
  cancelled=false;busy=false;approval=null;access.files=true;access.computerAccess=true;access.computer=true;access.browser=true;computerSession={enabled:true,home:"/fixture"};
  settings={...defaults,model:"text-context-fixture",protocol:"text",streaming:false,context:4096,rounds:0};
  project={path:"/fixture",name:"fixture"};files=["src/one.py"];attachments=[];imageAttachments=[];
  globalThis.textContextReads=0;globalThis.textCatalogSelected=false;
  native=async(name,args)=>name==="readFile" ? (textContextReads++,{path:args.path,content:"Fixture implementation",hash:"fixture-hash"}):{};
  modelRequest=async request=>{
    if(!textCatalogSelected){textCatalogSelected=true;return {message:{content:JSON.stringify({action:"cymalika_tools",arguments:{names:["read_file"]}})}};}
    if(!textContextReads)return {message:{content:JSON.stringify({action:"read_file",arguments:{path:"src/one.py"}})}};
    return {message:{content:JSON.stringify({action:"finish",message:"I read the fixture implementation and can explain it from that evidence."})}};
  };
  current={id:"text-context",mode:"build",messages:[],display:[],created:Date.now()};
  $("prompt").value="Read src/one.py and explain it.";
`,
  context,
);
await api.sendReal();
assert.equal(context.textContextReads, 1);
assert(
  api
    .getCurrent()
    .display.some((m) => /read the fixture implementation/.test(m.content)),
);
console.log(
  "PASS: text-action compatibility can select and execute a permitted tool through the compact catalog and finish at 4K context.",
);

vm.runInContext(
  `
  cancelled=false;busy=false;approval=null;access.computerAccess=true;access.computer=true;access.browser=true;computerSession={enabled:true,home:"/fixture"};
  settings={...defaults,model:"continuation-fixture",protocol:"native",streaming:false,context:8192,rounds:0};
  project=null;files=[];attachments=[];imageAttachments=[];
  globalThis.continuationCalls=0;
  native=async()=>({});
  modelRequest=async request=>{
    continuationCalls++;
    if(continuationCalls===1)return {message:{content:"A verified report with an unfinished"},done_reason:"length"};
    if(!request.body.messages.some(m=>m.role==="assistant" && m.content.includes("an unfinished")))throw Error("Cut-off report missing from model history");
    if(!request.body.messages[0].content.includes("Actual report ending"))throw Error("Report ending was not pinned across compaction");
    if(continuationCalls===2)return {message:{content:""},done_reason:"stop"};
    return {message:{content:"sentence completed. Report complete; runtime behavior was not tested."},done_reason:"stop"};
  };
  current={id:"continuation",mode:"build",messages:[],display:[],created:Date.now()};
  $("prompt").value="No more tool calls. Use my laptop to write a short report here from supplied notes.";
`,
  context,
);
await api.sendReal();
assert.equal(context.continuationCalls, 3);
assert(
  api
    .getCurrent()
    .messages.some(
      (m) => m.role === "assistant" && m.content.includes("an unfinished"),
    ),
);
assert(
  api
    .getCurrent()
    .display.some((m) =>
      m.content.includes("Report complete; runtime behavior was not tested."),
    ),
);
assert(!api.getCurrent().display.some((m) => m.role === "error"));
console.log(
  "PASS: actual agent retains truncated report text in model history, pins its ending, retries an empty continuation and finishes with the same model.",
);

vm.runInContext(
  `
 cancelled=false;busy=false;approval=null;access.computerAccess=false;computerSession=null;project=null;files=[];
 settings={...defaults,model:"existing-empty-fixture",protocol:"native",streaming:false,context:16384,maxTokens:0,rounds:0,recoveryPolicy:"continue"};
 globalThis.emptyAttempts=0;globalThis.previousTimer=setTimeout;
 setTimeout=fn=>{Promise.resolve().then(fn);return 1;};
 modelRequest=async request=>{emptyAttempts++;if(request.body.model!=="existing-empty-fixture"||request.body.options.num_predict!==-1)throw Error("Model switched or automatic output capped");return emptyAttempts<=5?{message:{content:""},done_reason:"length"}:{message:{content:"The same model recovered and completed the answer."},done_reason:"stop"};};
 current={id:"continuous-empty",mode:"ask",messages:[],display:[],created:Date.now()};$("prompt").value="Without tools, explain an API.";
`,
  context,
);
await api.sendReal();
assert.equal(context.emptyAttempts, 6);
assert(
  api
    .getCurrent()
    .display.some((m) => m.content.includes("same model recovered")),
);
assert(!api.getCurrent().display.some((m) => m.role === "error"));
vm.runInContext("setTimeout=previousTimer", context);
console.log(
  "PASS: continuous recovery survives five empty provider replies, keeps the existing model, sends automatic runtime output and completes without a fixed retry ceiling.",
);

vm.runInContext(
  `
 cancelled=false;busy=false;approval=null;settings.recoveryPolicy="continue";globalThis.stopRetryCalls=0;globalThis.stopRetryTimer=setTimeout;
 setTimeout=fn=>{Promise.resolve().then(()=>{window.cymalikaEmergencyStop();fn();});return 1;};
 modelRequest=async()=>{stopRetryCalls++;return {message:{content:""},done_reason:"stop"};};
 current={id:"stop-retry",mode:"ask",messages:[],display:[],created:Date.now()};$("prompt").value="Without tools, answer.";
`,
  context,
);
await api.sendReal();
assert.equal(context.stopRetryCalls, 1);
assert.equal(vm.runInContext("busy", context), false);
vm.runInContext("setTimeout=stopRetryTimer", context);
console.log(
  "PASS: Stop interrupts continuous empty-response recovery before another provider request.",
);

await new Promise((resolve) => setTimeout(resolve, 0));

// Discussing readiness/validation in a source analysis must not demand execution.
vm.runInContext(
  `
 cancelled=false;busy=false;approval=null;access.files=true;access.computerAccess=false;computerSession=null;imageAttachments=[];attachments=[];
 settings={...defaults,model:"existing-analysis-model",protocol:"native",streaming:false,context:16384,maxTokens:0,rounds:0,recoveryPolicy:"continue"};
 project={path:"/fixture",name:"fixture"};files=["src/app.py"];
 globalThis.staticAnalysisRequests=0;
 native=async action=>action==="readFile"?{path:"src/app.py",content:"def worker(): return 'pending'",hash:"analysis-source"}:{};
 modelRequest=async request=>{
   staticAnalysisRequests++;
   if(staticAnalysisRequests>2)throw Error("Static report was incorrectly retried");
   if(request.body.model!=="existing-analysis-model")throw Error("Model changed");
   return staticAnalysisRequests===1?{message:{tool_calls:[{function:{name:"read_file",arguments:{path:"src/app.py"}}}]}}:{message:{content:"Source analysis complete: src/app.py defines worker. Readiness remains unverified; no tests were run."}};
 };
 current={id:"static-readiness-report",mode:"build",messages:[],display:[],created:Date.now()};
 $("prompt").value="Finish a substantive read-only analysis. Explain integration gaps and readiness blockers, test coverage and deployment evidence. Do not edit files, install dependencies, run scans, start workers or connect to production. Distinguish source evidence from things not verified at runtime.";
`,
  context,
);
await api.sendReal();
assert.equal(context.staticAnalysisRequests, 2);
assert(
  api
    .getCurrent()
    .display.some(
      (m) =>
        m.role === "assistant" &&
        m.content.includes("Source analysis complete"),
    ),
);
assert(
  !api
    .getCurrent()
    .messages.some(
      (m) =>
        m.internal && m.content.includes("requested verification has not run"),
    ),
);
assert(!api.getCurrent().display.some((m) => m.role === "error"));

// A reporting-only turn must accept prose even when text-action compatibility is saved.
vm.runInContext(
  `
 cancelled=false;busy=false;
 settings.protocol="text";
 globalThis.reportingRequests=0;
 modelRequest=async request=>{
   reportingRequests++;
   if(reportingRequests>1)throw Error("Final prose was rejected as malformed action JSON");
   if(request.body.format||request.body.tools)throw Error("Reporting-only turn retained action format");
   return {message:{content:"Final report: source findings preserved; runtime checks were not run."}};
 };
 current={id:"text-mode-final-report",mode:"build",messages:[],display:[],created:Date.now()};
 $("prompt").value="Without tools, write the final source report from supplied evidence.";
`,
  context,
);
await api.sendReal();
assert.equal(context.reportingRequests, 1);
assert(
  api
    .getCurrent()
    .display.some(
      (m) => m.role === "assistant" && m.content.startsWith("Final report:"),
    ),
);
assert(!api.getCurrent().display.some((m) => m.role === "error"));
console.log(
  "PASS: static-analysis readiness discussion completes without invented execution requirements; reporting-only prose does not enter action-format recovery.",
);

vm.runInContext(
  `
 cancelled=false;busy=false;settings.protocol="native";settings.recoveryPolicy="continue";
 globalThis.shellAnalysisRequests=0;
 approveCommand=async()=>{taskCommands++;return {exit_code:0,output:"def worker(): return 'pending'"};};
 modelRequest=async request=>{
   shellAnalysisRequests++;
   if(shellAnalysisRequests>2)throw Error("Terminal source evidence was discarded");
   return shellAnalysisRequests===1?{message:{tool_calls:[{function:{name:"request_command",arguments:{command:"sed -n '1,80p' src/app.py",reason:"Read implementation"}}}]}}:{message:{content:"Shell source analysis complete: src/app.py defines worker; runtime not tested."}};
 };
 current={id:"terminal-source-analysis",mode:"build",messages:[],display:[],created:Date.now()};
 $("prompt").value="Perform a read-only analysis of this project and describe readiness blockers and test coverage. Do not run tests.";
`,
  context,
);
await api.sendReal();
assert.equal(context.shellAnalysisRequests, 2);
assert(
  api
    .getCurrent()
    .display.some(
      (m) =>
        m.role === "assistant" &&
        m.content.startsWith("Shell source analysis complete"),
    ),
);
assert(
  !api
    .getCurrent()
    .messages.some(
      (m) =>
        m.internal &&
        /not read any project files|requested verification has not run/.test(
          m.content,
        ),
    ),
);
console.log(
  "PASS: terminal source reads satisfy source-evidence accounting without becoming runtime verification or forcing redundant file reads.",
);

vm.runInContext(
  `
 cancelled=false;busy=false;approval=null;access.files=true;access.computerAccess=false;
 settings={...defaults,model:"same-checkpoint-model",protocol:"native",streaming:false,context:4096,maxTokens:0,recoveryPolicy:"continue",rounds:0};
 files=Array.from({length:7},(_,i)=>"src/part"+i+".py");
 globalThis.plannedReads=[];globalThis.planningCalls=0;globalThis.mainPlanningCalls=0;
 native=async(action,args)=>{if(action==="readFile"){plannedReads.push(args.path);return {path:args.path,content:"def part(): pass\\n".repeat(150),hash:args.path};}return {};};
 modelRequest=async (request,provider,textMode,options)=>{
   if(request.body.messages[0].content.startsWith("Return ONLY JSON")){
     if(options?.timeout!==90 || options?.internal!==true || request.body.options.num_predict!==1200)throw Error("Checkpoint must use bounded internal request");
     planningCalls++;
     return {message:{content:JSON.stringify({notes:"Six modules inspected. The seventh remains.",remaining:["seventh module"],ready_to_report:false,next_reads:[{path:"src/part6.py",start_line:1,line_count:30},{path:"../secret.txt"}]})}};
   }
   mainPlanningCalls++;
   if(mainPlanningCalls===1)return {message:{tool_calls:files.slice(0,6).map(path=>({function:{name:"read_file",arguments:{path}}}))}};
   if(!plannedReads.includes("src/part6.py"))throw Error("Model checkpoint read plan was not executed");
   return {message:{content:"Complete source report: all seven representative modules inspected; runtime not tested."}};
 };
 current={id:"checkpoint-read-plan",mode:"build",messages:[{role:"user",content:"Prior history "+"x".repeat(20000)},{role:"assistant",content:"Earlier answer "+"y".repeat(20000)}],display:[],created:Date.now()};
 $("prompt").value="Perform a read-only analysis of the project. Inspect representative implementation and test coverage; do not run tests.";
`,
  context,
);
await api.sendReal();
assert.equal(context.planningCalls, 1);
assert.equal(context.mainPlanningCalls, 2);
assert.equal(context.plannedReads.length, 7);
assert(!context.plannedReads.includes("../secret.txt"));
assert(
  api
    .getCurrent()
    .messages.some((m) =>
      m.toolCalls?.some((t) => t.plannedBy === "model_checkpoint"),
    ),
);
assert(
  api
    .getCurrent()
    .display.some(
      (m) =>
        m.role === "assistant" &&
        m.content.startsWith("Complete source report"),
    ),
);
console.log(
  "PASS: the same model's checkpoint selects real discovered next reads, executes through normal tools, ignores undiscovered paths and completes without operator steering.",
);

vm.runInContext(
  `
 cancelled=false;busy=false;approval=null;access.files=true;access.computerAccess=false;
 settings={...defaults,model:"checkpoint-timeout-fixture",protocol:"native",streaming:false,context:4096,maxTokens:0,recoveryPolicy:"continue",rounds:0};
 files=Array.from({length:6},(_,i)=>"src/part"+i+".py");
 globalThis.timeoutMainCalls=0;globalThis.timeoutCheckpointCalls=0;
 native=async(action,args)=>action==="readFile"?{path:args.path,content:"def part(): pass\\n".repeat(150),hash:args.path}:{};
 modelRequest=async(request,provider,textMode,options)=>{
   if(request.body.messages[0].content.startsWith("Return ONLY JSON")){
     timeoutCheckpointCalls++;
     if(options?.timeout!==90 || !options.internal)throw Error("Missing checkpoint deadline");
     throw Error("The request timed out");
   }
   timeoutMainCalls++;
   if(timeoutMainCalls===1)return {message:{tool_calls:files.map(path=>({function:{name:"read_file",arguments:{path}}}))}};
   return {message:{content:"Completed representative source analysis. Six source modules inspected; runtime was not tested."}};
 };
 current={id:"checkpoint-timeout",mode:"build",messages:[{role:"user",content:"Prior history "+"x".repeat(20000)},{role:"assistant",content:"Earlier answer "+"y".repeat(20000)}],display:[],created:Date.now()};
 $("prompt").value="Perform a read-only representative source analysis. No runtime checks.";
`,
  context,
);
await api.sendReal();
assert.equal(context.timeoutCheckpointCalls, 1);
assert.equal(context.timeoutMainCalls, 2);
assert(
  api
    .getCurrent()
    .display.some((m) =>
      m.content.startsWith("Completed representative source analysis."),
    ),
);
console.log(
  "PASS: optional checkpoint timeout preserves actual evidence and continues to the final answer.",
);
vm.runInContext(
  `
 cancelled=false;busy=false;approval=null;access.files=true;access.computerAccess=false;
 settings={...defaults,model:"old-chat-fixture",protocol:"native",streaming:false,context:4096,maxTokens:0,recoveryPolicy:"continue",rounds:0};
 files=Array.from({length:6},(_,i)=>"src/part"+i+".py");globalThis.oldChatCalls=0;
 native=async(action,args)=>action==="readFile"?{path:args.path,content:"def part(): pass",hash:args.path}:{};
 modelRequest=async request=>{
   if(request.body.messages[0].content.startsWith("Return ONLY JSON"))throw Error("Old conversation removal must not trigger checkpoint");
   oldChatCalls++;
   if(oldChatCalls===1)return {message:{tool_calls:files.map(path=>({function:{name:"read_file",arguments:{path}}}))}};
   return {message:{content:"Completed current analysis from six short reads. Runtime not tested."}};
 };
 current={id:"old-chat-no-checkpoint",mode:"build",messages:[{role:"user",content:"Prior task "+"x".repeat(20000)},{role:"assistant",content:"Old answer "+"y".repeat(20000)}],display:[],created:Date.now()};
 $("prompt").value="Perform a read-only representative source analysis. No runtime checks.";
`,
  context,
);
await api.sendReal();
assert.equal(context.oldChatCalls, 2);
assert(
  api
    .getCurrent()
    .display.some((m) => m.content.startsWith("Completed current analysis")),
);
console.log(
  "PASS: omitting old conversations does not trigger working-note generation for a small current task.",
);

vm.runInContext(
  `
 cancelled=false;busy=false;approval=null;tool=originalToolForDesktopRegression;
 access.files=true;access.edits=true;access.commands=true;access.computerAccess=true;access.computer=true;access.browser=true;computerSession={enabled:true,home:"/fixture"};
 settings={...defaults,model:"existing-dsml-fixture",protocol:"auto",streaming:false,context:16384,maxTokens:0,recoveryPolicy:"continue",rounds:0};
 project={path:"/fixture",name:"fixture"};files=["README.md"];attachments=[];imageAttachments=[];
 globalThis.dsmlRequests=0;globalThis.dsmlReads=0;
 native=async(action,args)=>{if(action==="readFile"){dsmlReads++;return {path:args.path,content:"Project implementation: fixture service, persistence and tests.",hash:"fixture-hash"};}return {};};
 modelRequest=async request=>{
   dsmlRequests++;
   if(dsmlRequests===1)return {message:{content:'<｜DSML｜ calls><｜DSML｜ invoke name="read_file">'}};
   if(dsmlRequests===2)return {message:{content:'<｜DSML｜ calls><｜DSML｜ invoke name="read_file"><｜DSML｜ parameter name="path" string="true">README.md</｜DSML｜ parameter></｜DSML｜ invoke></｜DSML｜ calls>'}};
   return {message:{content:"Completed source analysis report: fixture service, persistence and tests are documented in README.md. Runtime was not tested."}};
 };
 current={id:"dsml-recovery-report",mode:"build",messages:[],display:[],created:Date.now()};
 $("prompt").value="Read the project documentation and explain its structure. Read-only analysis, no runtime checks.";
`,
  context,
);
await api.sendReal();
assert.equal(context.dsmlRequests, 3);
assert.equal(context.dsmlReads, 1);
assert(
  api
    .getCurrent()
    .display.some((m) =>
      m.content.startsWith("Completed source analysis report:"),
    ),
);
assert(
  !api
    .getCurrent()
    .display.some(
      (m) => m.role === "assistant" && m.content.includes("<｜DSML｜"),
    ),
);
assert.equal(
  api.getCurrent().messages.filter((m) => m.role === "user" && !m.internal)
    .length,
  1,
);
console.log(
  "PASS: real agent loop repairs truncated DSML, executes the corrected read exactly once, and finishes its report without operator input or leaking tool markup as a final answer.",
);

// Persist a selected folder/chat, destroy renderer state, and restore via the real app paths.
vm.runInContext(
  `
 busy=false;cancelled=false;approval=null;access.computerAccess=false;computerSession=null;
 project={path:"/remember-a",name:"A"};projects=[project,{path:"/remember-b",name:"B"}];files=["README.md"];
 chats=[{id:"history-a",project:"/remember-a",title:"Architecture A",mode:"build",created:10,updated:30,messages:[{role:"user",content:"Analyse A"},{role:"assistant",content:"Verified source findings A: service layer calls the queue and persistence. Runtime remains untested."}],display:[{role:"user",content:"Analyse A",time:10},{role:"assistant",content:"Verified source findings A: service layer calls the queue and persistence. Runtime remains untested.",time:30}]},{id:"history-b",project:"/remember-b",title:"Architecture B",mode:"ask",created:20,messages:[{role:"user",content:"Explain B"}],display:[{role:"user",content:"Explain B",time:20}]}];
 current=chats[0];projectChats={"/remember-a":"history-a","/remember-b":"history-b"};
 globalThis.savedHistory=JSON.parse(JSON.stringify(persisted()));globalThis.restoreToolRuns=[];
 native=async(name,args)=>{restoreToolRuns.push(name);if(name==="openProject")return {path:args.path,name:args.path.endsWith("a")?"A":"B",files:["README.md"]};if(name==="revisions")return [];return {};};
 project=null;current=null;projectChats={};chats=JSON.parse(JSON.stringify(savedHistory.chats));projects=savedHistory.projects;
`,
  context,
);
await vm.runInContext("resumeSavedSession(savedHistory)", context);
assert.equal(api.getCurrent().id, "history-a");
assert.equal(
  api.getCurrent().messages[1].content,
  context.savedHistory.chats[0].messages[1].content,
);
assert(
  !context.restoreToolRuns.some((n) =>
    ["readFile", "executeCommand", "applyWrite"].includes(n),
  ),
);
await vm.runInContext(
  'activateProject({path:"/remember-b",name:"B",files:[]})',
  context,
);
assert.equal(api.getCurrent().id, "history-b");
await vm.runInContext(
  'activateProject({path:"/remember-a",name:"A",files:[]})',
  context,
);
assert.equal(api.getCurrent().id, "history-a");
vm.runInContext("newChat()", context);
assert.notEqual(api.getCurrent().id, "history-a");
assert.match(api.extraSystem(), /Verified source findings A/);
assert(!api.extraSystem().includes("Explain B"));
const remembered = await api.tool(
  {
    name: "project_history",
    args: { operation: "read", chat_id: "history-a" },
  },
  "ask",
);
assert.equal(remembered.messages.length, 2);
await assert.rejects(
  api.tool(
    {
      name: "project_history",
      args: { operation: "read", chat_id: "history-b" },
    },
    "ask",
  ),
  /this project's/,
);
vm.runInContext(
  `current.messages=[{role:"assistant",content:"",toolCalls:[{id:"pending-before-quit",name:"request_command",args:{command:"never execute this"}}]}];resumeConversation(current);resumeConversation(current);`,
  context,
);
assert.equal(
  api.getCurrent().messages.filter((m) => m.callId === "pending-before-quit")
    .length,
  1,
);
assert.match(api.getCurrent().messages.at(-1).content, /interrupted/);
assert(!context.restoreToolRuns.includes("executeCommand"));
console.log(
  "PASS: serialized app restart restores folder and exact chat; each folder resumes its own chat, new chats recall prior findings, cross-project retrieval is denied, and pending actions are never replayed.",
);

vm.runInContext(
  `
 busy=false;cancelled=false;approval=null;tool=originalToolForDesktopRegression;
 access.files=true;access.computerAccess=false;computerSession=null;
 settings={...defaults,model:"existing-recall-fixture",protocol:"native",streaming:false,context:16384,recoveryPolicy:"continue",rounds:0};
 project={path:"/remember-a",name:"A"};files=["README.md"];attachments=[];imageAttachments=[];
 current={id:"restored-recall",project:project.path,mode:"build",messages:[{role:"user",content:"Tell me about the project"},{role:"assistant",content:"Earlier source findings: queue and persistence layers are present; deployment was not verified."}],display:[],created:Date.now()};
 globalThis.recallRequestCount=0;globalThis.recallNativeCalls=[];
 native=async(name,args)=>{recallNativeCalls.push(name);if(["readFile","listFiles","search","executeCommand"].includes(name))throw Error("Recall question unexpectedly required new project inspection");return {};};
 modelRequest=async request=>{recallRequestCount++;if(recallRequestCount>1)throw Error("Recall answer incorrectly forced into fresh-file evidence recovery");return {message:{content:"From our previous conversation, I remember the project's queue and persistence layers. Deployment was not verified. This is saved historical knowledge, not a new file analysis."}};};
 $("prompt").value="What do you remember about this project from our previous conversation? Use saved history; this is a memory recall question, not a request to analyse the folder again.";
`,
  context,
);
await api.sendReal();
assert.equal(context.recallRequestCount, 1);
assert(
  !context.recallNativeCalls.some((n) =>
    ["readFile", "listFiles", "search", "executeCommand"].includes(n),
  ),
);
assert(
  api
    .getCurrent()
    .display.some((m) =>
      m.content.startsWith("From our previous conversation"),
    ),
);
assert(
  !api
    .getCurrent()
    .messages.some(
      (m) =>
        m.internal && m.content.includes("You have not read any project files"),
    ),
);
console.log(
  "PASS: real restored-chat recall finishes from historical knowledge without fresh file reads, commands or forced evidence recovery.",
);

// Saved server connections route through the real review/full-access path.
vm.runInContext(
  `current.mode='build';computerSession={enabled:true};desk.remoteConnections=[connectionProfile({id:'vps-fixture',name:'Fixture VPS',host:'fixture.invalid',identityFile:'/private/key-path',directory:'/srv/fixture'})];access.commands=true;access.computerAccess=true;reviewAction=actualReviewForTest;cancelled=false;approval=null;`,
  context,
);
const remoteCalls = [];
api.setNative(async (action, args) => {
  remoteCalls.push({ action, args });
  return { exit_code: 0, output: "/srv/fixture\n" };
});
const remoteList = await api.tool(
  { name: "remote_connections", args: {} },
  "ask",
);
assert.equal(remoteList[0].id, "vps-fixture");
assert.equal(JSON.stringify(remoteList).includes("/private/key-path"), false);
assert(api.allTools("build").some((t) => t.name === "remote_command"));
assert(!api.allTools("plan").some((t) => t.name === "remote_command"));
const remoteResult = await api.tool(
  {
    name: "remote_command",
    args: { connection: "vps-fixture", command: "pwd" },
  },
  "build",
);
assert.equal(remoteResult.exit_code, 0);
assert.equal(remoteCalls.length, 1);
assert.equal(remoteCalls[0].action, "remoteCommand");
assert.equal(remoteCalls[0].args.connection.host, "fixture.invalid");
assert.equal(
  vm.runInContext("approval", context),
  null,
  "Full access must not create an approval card",
);
await assert.rejects(
  api.tool(
    {
      name: "remote_command",
      args: { connection: "vps-fixture", command: "pwd" },
    },
    "ask",
  ),
  /Build/,
);
vm.runInContext("desk.remoteConnections[0].enabled=false", context);
assert(!api.allTools("build").some((t) => t.name === "remote_command"));
await assert.rejects(
  api.tool(
    {
      name: "remote_command",
      args: { connection: "vps-fixture", command: "pwd" },
    },
    "build",
  ),
  /disabled/,
);
assert.equal(remoteCalls.length, 1);
console.log(
  "PASS: saved VPS profiles, private-key path omission, mode gates, direct Full access execution and disabled-connection rejection.",
);

// GitHub MCP uses native auth and keeps repository arguments outside model control.
vm.runInContext(
  `project={path:'/fixture',name:'fixture'};current.mode='build';computerSession={enabled:true};access.computerAccess=true;access.extensions=true;cancelled=false;reviewAction=actualReviewForTest;desk.servers=[{id:'github-fixture',name:'GitHub fixture',authentication:'github-cli',endpoint:'https://api.githubcopilot.com/mcp/',version:'2025-11-25',repository:'Chosenbrain-BBH/chosenbbh',project:'/fixture'}];`,
  context,
);
const githubCalls = [];
api.setNative(async (action, a) => {
  assert.equal(action, "githubMCP");
  assert.equal(a.repository, "Chosenbrain-BBH/chosenbbh");
  assert.equal(a.request.headers.Authorization, undefined);
  githubCalls.push(a);
  const b = a.request.body;
  if (b.method === "initialize")
    return {
      data: { id: b.id, result: { protocolVersion: "2025-11-25" } },
      headers: {},
    };
  if (b.method === "notifications/initialized")
    return { data: {}, headers: {} };
  if (b.method === "tools/list")
    return {
      data: {
        id: b.id,
        result: {
          tools: [
            {
              name: "list_branches",
              annotations: { readOnlyHint: true },
              description: "List repo branches",
              inputSchema: {
                type: "object",
                properties: {
                  owner: { type: "string" },
                  repo: { type: "string" },
                  perPage: { type: "integer" },
                },
                required: ["owner", "repo"],
              },
            },
            {
              name: "get_me",
              description: "Current GitHub user",
              inputSchema: { type: "object", properties: {} },
            },
          ],
        },
      },
      headers: {},
    };
  if (b.method === "tools/call")
    return {
      data: { id: b.id, result: { content: [{ type: "text", text: "[]" }] } },
      headers: {},
    };
  assert.fail("Unexpected MCP method");
});
await vm.runInContext("discoverExtension(desk.servers[0])", context);
assert.equal(api.getDesk().servers[0].toolCount, 1);
const githubTool = api
  .allTools("build")
  .find((t) => t.description.includes("List repo branches"));
assert(githubTool);
assert.equal(githubTool.parameters.properties.owner, undefined);
assert.equal(githubTool.parameters.properties.repo, undefined);
const githubResult = await api.tool(
  { name: githubTool.name, args: { perPage: 5 } },
  "build",
);
assert.equal(githubResult.content[0].text, "[]");
const call = githubCalls.at(-1).request.body;
assert.equal(call.params.arguments.owner, "Chosenbrain-BBH");
assert.equal(call.params.arguments.repo, "chosenbbh");
assert.equal(call.params.arguments.perPage, 5);
vm.runInContext("project={path:'/other',name:'Other'}", context);
assert(!api.allTools("build").some((t) => t.name === githubTool.name));
await assert.rejects(
  api.tool({ name: githubTool.name, args: {} }, "build"),
  /current project/,
);
console.log(
  "PASS: real GitHub MCP discovery, native-only auth routing, repository injection, safe model schemas and cross-project revocation.",
);

// A genuine remote tool action must satisfy action tracking, so its final answer
// is accepted instead of being sent back to repeat the already completed checks.
vm.runInContext(
  `
  cancelled=false;busy=false;imageAttachments=[];attachments=[];approval=null;
  project={path:'/fixture',name:'fixture'}; files=[];
  settings={...defaults,model:'existing-model',streaming:false,rounds:8,context:32768};
  access.files=true;access.commands=true;access.extensions=true;access.computerAccess=true;
  computerSession={enabled:true};tool=api.coreTool;reviewAction=async(title,args,fn)=>fn();
  desk.remoteConnections=[{id:'test-vps',name:'Hostinger',host:'vps',directory:'/opt',enabled:true}];
  current={id:'both-integrations-regression',mode:'build',messages:[],display:[],created:Date.now()};
  globalThis.connectionRequests=0;globalThis.connectionExecutions=[];
  native=async(action,a)=>{
    connectionExecutions.push(action);
    if(action==='githubMCP')return {data:{id:a.request.body.id,result:{content:[{type:'text',text:'[]'}]}}};
    if(action==='remoteCommand')return {exit_code:0,output:'srv1622346\\n/opt\\nOLD_DEPLOYMENT_ABSENT'};
    return {};
  };
  const fixtureBranchTool=extensionTools.find(t=>extensionMap.get(t.name)?.tool.name==='list_branches');
  modelRequest=async request=>{
    connectionRequests++;
    if(connectionRequests===1 || connectionRequests===2)return {message:{tool_calls:[{function:{name:fixtureBranchTool.name,arguments:{perPage:100}}}]}};
    if(connectionRequests===3)return {message:{tool_calls:[{function:{name:'remote_command',arguments:{connection:'test-vps',command:'hostname'}}}]}};
    if(connectionRequests>4)throw Error('Completed checks were incorrectly restarted');
    return {message:{content:'GitHub returned an empty branch list. Hostinger returned srv1622346 with exit code 0. Both connections work; nothing was changed.'}};
  };
  $('prompt').value='Perform a fresh read-only connection test of BOTH integrations, then finish with a brief report. Use the connected GitHub MCP list_branches tool for Chosenbrain-BBH/chosenbbh. Use remote_connections to find ChosenBBH Hostinger VPS, then remote_command to run hostname. Its current working folder is /opt. Report actual results for GitHub and SSH separately. Do not deploy or change files.';
`,
  context,
);
await api.sendReal();
assert.equal(context.connectionRequests, 4);
assert.equal(
  context.connectionExecutions.filter((x) => x === "githubMCP").length,
  1,
);
assert.equal(
  context.connectionExecutions.filter((x) => x === "remoteCommand").length,
  1,
);
assert(
  api.getCurrent().display.some((m) => /Both connections work/.test(m.content)),
);
assert(
  !api
    .getCurrent()
    .messages.some((m) =>
      /No requested action has been performed/.test(m.content),
    ),
);
console.log(
  "PASS: real send loop reuses duplicate GitHub read, executes SSH once, and accepts final connection report without restarting checks.",
);

// Saving during startup must never overwrite the existing history with defaults.
vm.runInContext(
  `
 globalThis.historySaveCalls=[];stateLoaded=false;savingState=false;saveAgain=false;
 native=async(action,args)=>{historySaveCalls.push(action);return true;};
`,
  context,
);
await vm.runInContext("save()", context);
assert.equal(context.historySaveCalls.length, 0);
vm.runInContext(
  `
 stateLoaded=true;globalThis.pendingHistorySave=null;
 native=(action,args)=>{historySaveCalls.push({action,args});return new Promise(resolve=>pendingHistorySave=resolve);};
`,
  context,
);
const saveOne = vm.runInContext("save()", context);
await vm.runInContext("save()", context);
assert.equal(
  context.historySaveCalls.length,
  1,
  "Only one history snapshot crosses the native bridge at once",
);
context.pendingHistorySave(true);
await saveOne;
assert.equal(vm.runInContext("savingState", context), false);
console.log(
  "PASS: startup cannot save empty defaults and concurrent history saves are coalesced.",
);
vm.runInContext(
  `native=async(action,args)=>({archived_result:'a'.repeat(64),total_bytes:args.text?.length});`,
  context,
);
const largeObservation = { output: "x".repeat(100000) };
const archived = await vm.runInContext(
  'storedToolResult({output:"x".repeat(100000)},"search_project")',
  context,
);
assert.equal(archived.archived_result, "a".repeat(64));
const page = await vm.runInContext(
  'storedToolResult({text:"x".repeat(17000)},"read_tool_result")',
  context,
);
assert.equal(
  page.text.length,
  17000,
  "Archive pages are not recursively re-archived before the model sees them",
);
console.log(
  "PASS: large observations leave the live transcript while archive-read pages remain directly usable.",
);

vm.runInContext(
  `
 cancelled=false;busy=false;imageAttachments=[];attachments=[];approval=null;
 settings={...defaults,model:'existing-model',streaming:false,rounds:4};
 project={path:'/fixture',name:'Fixture'};files=[];
 desk.remoteConnections=[{id:'saved-vps',name:'Hostinger',host:'fixture-vps',enabled:true}];
 current={id:'ask-server-routing',mode:'ask',messages:[],display:[],created:Date.now()};
 globalThis.serverRoutingRequests=0;
 modelRequest=async()=>{serverRoutingRequests++;throw Error('Ask must explain missing command capability before making provider requests');};
 $('prompt').value='Check whether the Hostinger engine is running';
`,
  context,
);
await api.sendReal();
assert.equal(context.serverRoutingRequests, 0);
assert.match(api.getCurrent().display.at(-1).content, /Choose Build/);
vm.runInContext(
  `
 cancelled=false;busy=false;imageAttachments=[];attachments=[];approval=null;
 settings={...defaults,model:'existing-model',streaming:false,rounds:4};
 access.computerAccess=true;access.browser=true;access.commands=true;
 current={id:'build-server-routing',mode:'build',messages:[],display:[],created:Date.now()};
 globalThis.serverRoutingOffers=[];globalThis.serverRoutingRuns=0;
 native=async(action,args)=>{
   if(action==='remoteCommand'){serverRoutingRuns++;return {exit_code:0,output:'fixture-vps'};}
   return {};
 };
 reviewAction=async(title,args,fn)=>fn();tool=api.coreTool;
 modelRequest=async request=>{
   const names=(request.body.tools||[]).map(t=>t.function?.name||t.name);serverRoutingOffers.push(names);
   if(serverRoutingOffers.length===1)return {message:{tool_calls:[{function:{name:'remote_command',arguments:{connection:'saved-vps',command:'hostname'}}}]}};
   return {message:{content:'The saved Hostinger SSH connection returned fixture-vps with exit code 0. This verifies connectivity only, not engine readiness. No changes were made.'}};
 };
 $('prompt').value='Check whether the Hostinger engine is running';
`,
  context,
);
await api.sendReal();
assert.equal(context.serverRoutingRuns, 1);
assert(context.serverRoutingOffers[0].includes("remote_command"));
assert(!context.serverRoutingOffers[0].some((n) => n.startsWith("browser_")));
assert(context.serverRoutingOffers[1].includes("browser_search"));
console.log(
  "PASS: Ask explains the Build requirement; operational server checks offer SSH before browsing and restore browsing after a direct server attempt.",
);

vm.runInContext(
  `
 cancelled=false;busy=false;tool=api.coreTool;approveCommand=actualCommandForTest;
 access.files=true;access.commands=true;access.git=true;access.computerAccess=true;computerSession={enabled:true};
 settings={...defaults,model:'existing-model',context:16384};
 project={path:'/toolbox-fixture',name:'Fixture'};
 current={id:'toolbox',mode:'build',messages:[],display:[],created:Date.now()};
 desk.remoteConnections=[{id:'saved-vps',host:'fixture-vps',name:'Fixture VPS',enabled:true}];
 desk.memories['/toolbox-fixture']='Previous engine inspection found a missing worker.';
 chats=[{id:'same',project:'/toolbox-fixture',display:[{role:'assistant',content:'Engine worker remains offline.'}]},{id:'other',project:'/other',display:[{role:'assistant',content:'Private unrelated engine details.'}]}];
 globalThis.toolboxCalls=[];globalThis.checkExit=1;
 native=async(action,args)=>{
  toolboxCalls.push({action,args});
  if(action==='listFiles')return ['worker.py','package.json','tests/test_worker.py'];
  if(action==='readFile')return {content:args.path==='package.json'?'{"scripts":{"test":"node --test"}}':'class Worker:\\n    def run(self):\\n        pass',hash:'fixture-hash'};
  if(action==='search')return {match_count:1,matches:[{path:'worker.py',line:1,text:'class Worker:'}]};
  if(action==='prepareCommand')return {id:'check',command:args.command,cwd:'/toolbox-fixture'};
  if(action==='executeCommand')return {exit_code:checkExit,output:checkExit?'one test failed':'checks finished'};
  if(action==='remoteCommand')return {exit_code:0,output:'fixture-vps'};
  if(action==='gitChange')return {exit_code:0,output:'checkpoint created'};
  return {};
 };
 reviewAction=async(title,args,fn)=>fn();
`,
  context,
);
assert.equal((await api.tool({ name: "code_map", args: {} }, "ask")).total, 2);
const declarations = await api.tool(
  {
    name: "code_symbols",
    args: { path: "worker.py", start_line: 1, line_count: 2 },
  },
  "ask",
);
assert.deepEqual(
  Array.from(declarations.symbols, (x) => x.name),
  ["Worker", "run"],
);
assert.equal(
  declarations.hash,
  undefined,
  "symbols must not authorize a full-source overwrite",
);
assert.equal(
  (
    await api.tool(
      { name: "code_references", args: { symbol: "Worker" } },
      "ask",
    )
  ).match_count,
  1,
);
assert(
  (await api.tool({ name: "project_checks", args: {} }, "ask")).checks.some(
    (x) => x.command === "npm run test",
  ),
);
const memory = await api.tool(
  { name: "memory_search", args: { query: "engine" } },
  "ask",
);
assert.equal(memory.historical, true);
assert.equal(memory.matches.length, 2);
assert(!JSON.stringify(memory).includes("unrelated"));
assert.equal(
  (
    await api.tool(
      {
        name: "run_checks",
        args: { command: "node --test", reason: "Verify fixture" },
      },
      "build",
    )
  ).passed,
  false,
);
vm.runInContext("checkExit=0", context);
assert.equal(
  (
    await api.tool(
      {
        name: "run_checks",
        args: { command: "node --test", reason: "Verify fixture" },
      },
      "build",
    )
  ).passed,
  true,
);
assert.equal(
  (
    await api.tool(
      {
        name: "run_checks",
        args: { command: "pytest | tail -1", reason: "Verify fixture" },
      },
      "build",
    )
  ).passed,
  null,
);
await assert.rejects(
  api.tool({ name: "run_checks", args: { command: "anything" } }, "ask"),
  /Build/,
);
await api.tool(
  {
    name: "server_status",
    args: { connection: "saved-vps", service: "worker.service" },
  },
  "build",
);
await api.tool(
  {
    name: "server_logs",
    args: { connection: "saved-vps", service: "worker.service", lines: 20 },
  },
  "build",
);
const remote = context.toolboxCalls.filter((x) => x.action === "remoteCommand");
assert.match(remote[0].args.command, /systemctl status/);
assert.match(remote[1].args.command, /journalctl/);
await assert.rejects(
  api.tool(
    { name: "server_status", args: { connection: "disabled" } },
    "build",
  ),
  /disabled|missing/,
);
await assert.rejects(
  api.tool(
    {
      name: "server_logs",
      args: { connection: "saved-vps", service: "worker; bad" },
    },
    "build",
  ),
  /shell syntax/,
);
await api.tool(
  {
    name: "git_checkpoint",
    args: {
      files: ["worker.py"],
      message: "Checkpoint fixture",
      reason: "Save reviewed work",
    },
  },
  "build",
);
assert.equal(
  context.toolboxCalls.filter((x) => x.action === "gitChange").length,
  1,
);
console.log(
  "PASS: real toolbox handlers use native file/command/server/Git bridges; memory stays project-scoped; failed or masked checks never claim success.",
);

vm.runInContext(
  `
 cancelled=false;busy=false;imageAttachments=[];attachments=[];tool=api.coreTool;
 access.files=true;access.commands=true;access.computerAccess=false;
 project={path:'/credential-fixture',name:'Fixture'};files=[];chats=[];
 current={id:'credential-lookup-completion',mode:'ask',messages:[],display:[],created:Date.now()};
 settings={...defaults,provider:'ollama',model:'existing-model',streaming:false,rounds:0,recoveryPolicy:'continue'};
 globalThis.credentialLookupRequests=0;
 native=async action=>{
   if(action==='credentialInventory')return [{path:'.local/hackerone-owner-connection/credential.json',credential_fields_present:['identifier','token'],secret_values_returned:false},{path:'.local/hackerone/review.json',credential_fields_present:[],secret_values_returned:false}];
   if(action==='readFile')throw Error('Metadata lookup must not be forced into reading credentials or source');
   return {};
 };
 modelRequest=async()=>{
   credentialLookupRequests++;
   if(credentialLookupRequests===1)return {message:{tool_calls:[{function:{name:'credential_locations',arguments:{query:'hackerone'}}}]}};
   if(credentialLookupRequests>2)throw Error('Completed credential lookup incorrectly restarted');
   return {message:{content:'Found .local/hackerone-owner-connection/credential.json. The token and identifier fields are present. No secret values were read into chat. API validity was not tested.'}};
 };
 $('prompt').value='Before asking me for another HackerOne token, use credential_locations with query hackerone to find the saved credential in this project yourself. Tell me its path and whether token and identifier fields are present. Return metadata only: do not read, print or send secret values, do not run commands and do not change anything. Do not claim the token is valid based only on presence.';
`,
  context,
);
await api.sendReal();
assert.equal(context.credentialLookupRequests, 2);
const lookupChat = api.getCurrent();
assert.match(lookupChat.display.at(-1).content, /Found .*credential.json/);
const lookup = JSON.parse(
  lookupChat.messages.find(
    (m) => m.role === "tool" && m.name === "credential_locations",
  ).content,
);
assert.equal(lookup.total, 1);
assert.equal(lookup.candidate_files_scanned, 2);
console.log(
  "PASS: saved-credential metadata lookup finishes without forced source reads, secret exposure or extra provider turns.",
);

vm.runInContext(
  `
 cancelled=false;busy=false;approval=null;tool=originalToolForDesktopRegression;
 access.files=true;access.commands=true;access.edits=true;access.computerAccess=true;
 settings={...defaults,provider:"ollama",model:"existing-deployment-model",protocol:"native",streaming:false,context:16384,recoveryPolicy:"continue",rounds:0};
 project={path:"/fixture",name:"fixture"};files=["deployment/compose.json"];attachments=[];imageAttachments=[];
 desk.remoteConnections=[{id:"vps-fixture",name:"Production VPS",host:"fixture.invalid",user:"root",directory:"/opt",enabled:true}];
 globalThis.deploymentCalls=0;globalThis.deploymentNativeCommands=[];
 native=async(action,args)=>{if(action==="remoteCommand"){deploymentNativeCommands.push(args.command);return {exit_code:0,output:args.command==="hostname"?"fixture server: no app deployed":"fixture startup verified: health 200; heartbeat advanced"};}return {};};
 modelRequest=async request=>{
   deploymentCalls++;
   if(deploymentCalls===1)return {message:{tool_calls:[{function:{name:"remote_command",arguments:{connection:"Production VPS",command:"hostname",reason:"Inspect current server"}}}]}};
   if(deploymentCalls===2)return {message:{content:"No deploy was performed: no artifacts on the host. Say the word and I will transfer the available source and bring it up."}};
   if(deploymentCalls===3){
     if(!request.body.messages.some(m=>m.content?.includes("An empty remote app directory is a deployment step")))throw Error("Missing authorized follow-through guidance");
     return {message:{tool_calls:[{function:{name:"remote_command",arguments:{connection:"vps-fixture",command:"fixture-deploy-and-check",reason:"Perform fixture deployment and verification"}}}]}};
   }
   return {message:{content:"Deployment verified in fixture: health returned 200 and heartbeat advanced."}};
 };
 current={id:"deployment-follow-through",mode:"build",messages:[],display:[],created:Date.now()};
 $("prompt").value="Deploy the app to the saved Hostinger VPS and verify it works.";
`,
  context,
);
await api.sendReal();
assert.equal(context.deploymentCalls, 4);
assert.deepEqual(Array.from(context.deploymentNativeCommands), [
  "hostname",
  "fixture-deploy-and-check",
]);
assert(
  api
    .getCurrent()
    .display.some((m) =>
      m.content.startsWith("Deployment verified in fixture"),
    ),
);
assert(!api.getCurrent().display.some((m) => m.role === "approval"));
assert(
  !api.getCurrent().display.some((m) => m.content.includes("Say the word")),
);
console.log(
  "PASS: real agent loop continues past inspection-only deployment deferral with Full access, resolves unique connection names, executes the next tool and delivers verified fixture results without approval cards.",
);

vm.runInContext(
  `
 cancelled=false;busy=false;approval=null;
 globalThis.deferredAgainCalls=0;
 modelRequest=async()=>{deferredAgainCalls++;return {message:{content:"Say the word and I will transfer the source and deploy."}};};
 current={id:"no-progress-deployment",mode:"build",messages:[],display:[],created:Date.now()};
 $("prompt").value="Deploy the app on the saved Hostinger VPS.";
`,
  context,
);
await api.sendReal();
assert.equal(context.deferredAgainCalls, 3);
assert(
  api
    .getCurrent()
    .display.some(
      (m) =>
        m.role === "assistant" &&
        m.content.startsWith("Deployment is incomplete:"),
    ),
);
assert(
  !api.getCurrent().display.some((m) => m.content.includes("Say the word")),
);
console.log(
  "PASS: repeated authorization deferrals end honestly as incomplete instead of an infinite recovery or a false success summary.",
);
