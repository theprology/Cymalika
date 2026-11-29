const assert = require("node:assert/strict");
const { githubMCP, githubRequest } = require("./github-mcp.cjs");
const repo = "Chosenbrain-BBH/chosenbbh";
const base = {
  repository: repo,
  request: {
    url: "https://unrelated.invalid/",
    headers: {
      Authorization: "user-supplied",
      Host: "unrelated.invalid",
      "MCP-Protocol-Version": "2025-11-25",
    },
    body: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "list_branches",
        arguments: { owner: "Chosenbrain-BBH", repo: "chosenbbh" },
      },
    },
  },
};
const req = githubRequest(base);
assert.equal(req.url, "https://api.githubcopilot.com/mcp/");
assert.equal(req.headers.Authorization, undefined);
assert.equal(req.headers.Host, undefined);
assert.throws(
  () => githubRequest({ ...base, repository: "../other" }),
  /repository/,
);
assert.throws(
  () =>
    githubRequest({ ...base, request: { body: { method: "resources/read" } } }),
  /Unsupported/,
);
assert.throws(
  () =>
    githubRequest({
      ...base,
      request: {
        body: {
          method: "tools/call",
          params: { arguments: { owner: "another", repo: "private" } },
        },
      },
    }),
  /scoped/,
);
(async () => {
  const secret = "gho_NOT_A_REAL_TOKEN_FOR_TESTING_123";
  let seen;
  const response = await githubMCP(
    base,
    async (a) => {
      seen = a;
      return { data: { text: secret } };
    },
    null,
    async () => secret,
  );
  assert.equal(seen.headers.Authorization, "Bearer " + secret);
  assert.equal(JSON.stringify(response).includes(secret), false);
  assert.equal(response.data.text, "[redacted]");
  await assert.rejects(
    githubMCP(
      base,
      async () => {
        throw Error("reflected " + secret);
      },
      null,
      async () => secret,
    ),
    (e) => !e.message.includes(secret),
  );
  await assert.rejects(
    githubMCP(
      base,
      async () => assert.fail("Must not send request"),
      null,
      async () => {
        throw Error("CLI missing");
      },
    ),
    /Sign in/,
  );
  console.log(
    "PASS: GitHub MCP fixed origin, repository boundary, safe headers, native-only credentials and reflected-secret redaction.",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
