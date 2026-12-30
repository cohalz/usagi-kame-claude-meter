const test = require("node:test"), assert = require("node:assert/strict");
const { createHandler } = require("../mcp/server.js");
const NOW = Date.parse("2026-12-22T11:20:00+09:00");
const OUT = JSON.stringify({ local_command: "usage", result: "Current session: 11% used · resets Dec 22 at 1:50pm (Asia/Tokyo)\nCurrent week (all models): 36% used · resets Dec 23 at 12am (Asia/Tokyo)" });
const call = (h, method, params, id = 1) => h({ jsonrpc: "2.0", id, method, params });

test("ツールは読み取り専用の1つだけ", async () => {
  const { result } = await call(createHandler(), "tools/list");
  assert.deepEqual(result.tools.map((t) => t.name), ["get_usage"]);
  assert.equal(result.tools[0].annotations.readOnlyHint, true);
});
test("使用量を返し、1分以内と同時の呼び出しでは claude を起動し直さない", async () => {
  let runs = 0, t = NOW;
  const h = createHandler({ run: async () => (runs++, OUT), now: () => t });
  const go = () => call(h, "tools/call", { name: "get_usage" });
  const [a] = await Promise.all([go(), go()]);
  assert.equal(a.result.structuredContent.five.used, 11);
  assert.equal(a.result.structuredContent.week.used, 36);
  assert.equal(a.result.structuredContent.readAt, NOW);
  await go(); assert.equal(runs, 1);
  t += 61e3; await go(); assert.equal(runs, 2);
});
test("失敗はツールのエラーとして返し、次の呼び出しで読み直せる", async () => {
  let ok = false;
  const h = createHandler({ run: async () => { if (!ok) throw new Error("だめ"); return OUT; } });
  assert.equal((await call(h, "tools/call", { name: "get_usage" })).result.isError, true);
  ok = true;
  assert.ok(!(await call(h, "tools/call", { name: "get_usage" })).result.isError);
});
test("初期化・通知・知らない呼び出し", async () => {
  const h = createHandler();
  assert.equal((await call(h, "initialize", { protocolVersion: "2025-06-18" })).result.protocolVersion, "2025-06-18");
  assert.equal(await h({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
  assert.equal((await call(h, "tools/call", { name: "exec" })).error.code, -32602);
  assert.equal((await call(h, "x")).error.code, -32601);
});
