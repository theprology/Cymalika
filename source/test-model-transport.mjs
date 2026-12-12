import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {
  isRetryableModelTransportError,
  newStream,
  streamLine,
  streamResult,
} from "./web/advanced-engine.mjs";

for (const message of [
  "cannot parse response",
  "NSURLErrorDomain Code=-1017",
  "The API returned an invalid streaming event.",
  "API 503: unavailable",
])
  assert.equal(
    isRetryableModelTransportError(new Error(message)),
    true,
    message,
  );
for (const message of [
  "cancelled",
  "AbortError",
  "API 401: invalid streaming event",
  "API 400: bad request",
  "context length exceeded",
])
  assert.equal(
    isRetryableModelTransportError(new Error(message)),
    false,
    message,
  );

const source = fs.readFileSync(
  new URL("./web/features.mjs", import.meta.url),
  "utf8",
);
const start = source.indexOf("const bufferedModelConnections = new Set();");
const end = source.indexOf('$("workbenchButton").onclick', start);
assert.ok(start > 0 && end > start);
function harness(mode) {
  const buffered = [],
    actions = [],
    activities = [],
    pending = new Map(),
    streamCallbacks = new Map();
  const answer = {
    choices: [{ message: { content: "Verified report", tool_calls: [] } }],
  };
  const node = () => ({
    append() {},
    replaceChildren() {},
    remove() {},
    classList: { add() {} },
    isConnected: false,
  });
  const ctx = vm.createContext({
    taskEpoch: 1,
    cancelled: false,
    settings: { streaming: true },
    rpcSession: "test",
    seq: 0,
    pending,
    streamCallbacks,
    newStream,
    streamLine,
    streamResult,
    isRetryableModelTransportError,
    elem: node,
    $: node,
    assistantName: () => "Fixture",
    richText() {},
    visibleModelText: (x) => x,
    addActivity: (...a) => activities.push(a),
    record: (...a) => actions.push(a),
    native: async (action, req) => {
      actions.push(action);
      if (action === "cancelStream") return true;
      assert.equal(action, "request");
      buffered.push(req);
      if (mode === "fallback-fails") throw Error("cannot parse response");
      return answer;
    },
    window: {
      webkit: {
        messageHandlers: {
          cymalika: {
            postMessage(message) {
              queueMicrotask(() => {
                const callback = streamCallbacks.get(message.id);
                const waiter = pending.get(message.id);
                if (mode === "malformed") {
                  callback(
                    'data: {"choices":[{"delta":{"content":"discard this partial"}}]}',
                  );
                  callback("data: broken JSON");
                  waiter.reject(Error("cancelled"));
                } else if (mode === "cancel") {
                  ctx.cancelled = true;
                  waiter.reject(Error("cannot parse response"));
                } else if (mode === "changed-task") {
                  ctx.taskEpoch++;
                  waiter.reject(Error("cannot parse response"));
                } else
                  waiter.reject(
                    Error(
                      mode === "auth"
                        ? "API 401: unauthorized"
                        : "cannot parse response",
                    ),
                  );
                pending.delete(message.id);
              });
            },
          },
        },
      },
    },
  });
  vm.runInContext(
    source.slice(start, end) + "\nglobalThis.run = modelRequest;",
    ctx,
  );
  return { ctx, buffered, actions, activities, streamCallbacks, answer };
}
const request = () => ({
  url: "https://provider.invalid/v1/chat/completions",
  body: {
    model: "existing-model",
    messages: [
      { role: "tool", content: "verified evidence", tool_call_id: "done" },
    ],
    tools: [{ type: "function", function: { name: "read_file" } }],
  },
});
for (const mode of ["transport", "malformed"]) {
  const h = harness(mode),
    req = request(),
    expected = JSON.stringify(req.body);
  assert.equal(await h.ctx.run(req, "openai", false), h.answer);
  assert.equal(h.buffered.length, 1);
  assert.equal(h.buffered[0].body.stream, false);
  assert.equal(h.buffered[0].body.model, "existing-model");
  assert.equal(
    JSON.stringify(h.buffered[0].body.messages),
    JSON.stringify(request().body.messages),
  );
  assert.equal(
    JSON.stringify(h.buffered[0].body.tools),
    JSON.stringify(request().body.tools),
  );
  assert.equal(h.ctx.settings.streaming, true);
  assert.equal(h.streamCallbacks.size, 0);
  assert.ok(!h.actions.includes("cancel"), "must not cancel tools/permissions");
  await h.ctx.run(request(), "openai", false);
  assert.equal(
    h.activities.length,
    1,
    "subsequent same-connection requests bypass broken stream",
  );
  assert.equal(h.buffered.length, 2);
}
for (const mode of ["auth", "cancel", "changed-task"]) {
  const h = harness(mode);
  await assert.rejects(h.ctx.run(request(), "openai", false));
  assert.equal(
    h.buffered.length,
    0,
    "must not retry authentication failures or a stopped task",
  );
  assert.equal(h.streamCallbacks.size, 0);
}
{
  const h = harness("fallback-fails");
  await assert.rejects(
    h.ctx.run(request(), "openai", false),
    /cannot parse response/,
  );
  assert.equal(
    h.buffered.length,
    1,
    "one fallback request; caller controls further retries",
  );
}
console.log(
  "PASS: transport recovery preserves existing model, tool evidence and schemas; discards partial streams; stops on cancellation/auth failures; never cancels tools.",
);

{
  const h = harness("transport");
  await h.ctx.run(request(), "openai", false, {internal:true,timeout:90});
  assert.equal(h.buffered[0].timeout, 90);
  assert.equal(h.buffered[0].body.stream, false);
  assert.equal(h.streamCallbacks.size, 0);
  assert.equal(h.actions.filter(x => x === "request").length, 1);
}
