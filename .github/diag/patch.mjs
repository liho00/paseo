import { readFileSync, writeFileSync } from "node:fs";
function patch(file, from, to) {
  const s = readFileSync(file, "utf8");
  if (!s.includes(from)) throw new Error(`anchor missing in ${file}: ${from}`);
  writeFileSync(file, s.replace(from, to));
}
const pw = "node_modules/@vitest/browser-playwright/dist/index.js";
patch(
  pw,
  "this.browser = await playwright[this.browserName].launch(launchOptions);",
  `this.browser = await playwright[this.browserName].launch(launchOptions);
				this.browser.on("disconnected", () => console.error("[DIAG] browser disconnected", new Date().toISOString()));`,
);
patch(
  pw,
  "const page = await context.newPage();",
  `const page = await context.newPage();
		page.on("crash", () => console.error("[DIAG] page crash", new Date().toISOString()));
		page.on("close", () => console.error("[DIAG] page close", new Date().toISOString()));
		page.on("framenavigated", (f) => { if (f === page.mainFrame()) console.error("[DIAG] main framenavigated", f.url(), new Date().toISOString()); });
		try {
			const cdp = await context.newCDPSession(page);
			await cdp.send("Page.enable");
			await cdp.send("Network.enable");
			const ws = new Map();
			cdp.on("Page.frameRequestedNavigation", (e) => console.error("[DIAG] frameRequestedNavigation", e.frameId, e.reason, e.disposition, e.url, new Date().toISOString()));
			cdp.on("Page.frameStartedLoading", (e) => console.error("[DIAG] frameStartedLoading", e.frameId, new Date().toISOString()));
			cdp.on("Network.webSocketCreated", (e) => { ws.set(e.requestId, e.url); if (!e.url.includes("browserv") && !e.url.includes("__vitest_browser_api__")) console.error("[DIAG] wsCreated", e.requestId, e.url.slice(0, 120), new Date().toISOString()); });
			cdp.on("Network.webSocketClosed", (e) => { const u = ws.get(e.requestId) ?? "?"; if (!u.includes("127.0.0.1:67")) console.error("[DIAG] wsClosed", e.requestId, u.slice(0, 120), new Date().toISOString()); });
			cdp.on("Network.webSocketFrameError", (e) => console.error("[DIAG] wsFrameError", e.requestId, ws.get(e.requestId), e.errorMessage, new Date().toISOString()));
			const main = await cdp.send("Page.getFrameTree");
			console.error("[DIAG] main frame id", main.frameTree.frame.id);
		} catch (e) { console.error("[DIAG] cdp failed", String(e)); }`,
);
const api = "node_modules/@vitest/browser/dist/index.js";
patch(
  api,
  `ws.on("close", () => {
				debug?.("[%s] Browser API disconnected from %s", rpcId, type);`,
  `ws.on("close", (code, reason) => {
				console.error("[DIAG] ws close", type, rpcId, code, String(reason), new Date().toISOString());
				debug?.("[%s] Browser API disconnected from %s", rpcId, type);`,
);
const viteServer = "node_modules/vite/dist/node/chunks/config.js";
patch(
  viteServer,
  `		socket.on("close", () => {
			emitCustomEvent("vite:client:disconnect", void 0, socket);`,
  `		socket.on("close", (code, reason) => {
			console.error("[DIAG] hmr server socket close", code, String(reason), new Date().toISOString());
			emitCustomEvent("vite:client:disconnect", void 0, socket);`,
);
patch(
  viteServer,
  `		close() {
			if (hmrServerWsListener && wsServer) wsServer.off("upgrade", hmrServerWsListener);`,
  `		close() {
			console.error("[DIAG] hmr channel close", new Date().toISOString(), new Error().stack);
			if (hmrServerWsListener && wsServer) wsServer.off("upgrade", hmrServerWsListener);`,
);
const viteClient = "node_modules/vite/dist/client/client.mjs";
patch(
  viteClient,
  `socket.addEventListener("close", async () => {`,
  `socket.addEventListener("close", async (ev) => {
					console.log("[DIAG-HMR] close", ev.code, ev.reason, ev.wasClean, location.href, new Date().toISOString());`,
);
patch(
  viteClient,
  `			if (payload.event === "vite:ws:disconnect") {`,
  `			if (payload.event === "vite:ws:disconnect") {
				console.log("[DIAG-HMR] disconnect handler willUnload", willUnload, location.href);`,
);
console.log("diag3 patches applied");
