const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { EventEmitter } = require("node:events");
class Window {
  constructor() {
    this.webContents = new EventEmitter();
    Object.assign(this.webContents, {
      session: {
        setPermissionRequestHandler() {},
        setPermissionCheckHandler() {},
        on() {},
      },
      setWindowOpenHandler() {},
      getURL: () => this.url,
      executeJavaScript: async () => ({ text: "Loaded page", elements: [] }),
      isLoadingMainFrame: () => this.loading,
    });
  }
  isDestroyed() {
    return false;
  }
  setTitle(value) {
    this.title = value;
  }
  setProgressBar(value) {
    this.progress = value;
  }
  show() {}
  async loadURL(url) {
    this.url = url;
    this.webContents.emit("did-start-loading");
    this.webContents.emit("did-finish-load");
  }
}
const mod = { exports: {} };
vm.runInNewContext(fs.readFileSync(require.resolve("./browser.cjs"), "utf8"), {
  module: mod,
  URL,
  require: (n) => (n === "electron" ? { BrowserWindow: Window } : require(n)),
});
(async () => {
  const browser = new mod.exports.Browser(
    { require() {}, fullComputer: true },
    null,
  );
  await browser.open("https://example.org");
  assert.match(browser.window.title, /example.org/);
  assert.equal((await browser.read()).text, "Loaded page");
  browser.window.loading = true;
  await assert.rejects(browser.read(), /still loading/);
  browser.window.loading = false;
  browser.snapshot = "old";
  browser.window.webContents.emit(
    "did-fail-load",
    null,
    -105,
    "Name resolution failed",
    "https://example.org",
    true,
  );
  await assert.rejects(browser.read(), /Name resolution failed/);
  assert.equal(browser.snapshot, "");
  assert.match(browser.window.title, /could not open/);
  await browser.open("https://example.org/retry");
  assert.equal(browser.navigationError, null);
  browser.window.webContents.emit("render-process-gone");
  await assert.rejects(browser.read(), /stopped responding/);
  console.log(
    "PASS: desktop browser displays navigation status and rejects unfinished/failed page observations.",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
