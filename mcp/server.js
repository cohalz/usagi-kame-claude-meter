#!/usr/bin/env node
// Claude Code の使用量だけを返すローカル MCP サーバー（stdio、依存なし）。
// ツールは引数なし・読み取り専用の get_usage だけ。受け取った値をコマンドへ渡すことはない。
const { execFile } = require("node:child_process");
const os = require("node:os"), path = require("node:path"), readline = require("node:readline");
const { parseUsage } = require("../app/usage.js");

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const KEEP = 60e3; // 続けて呼ばれても claude を起動しすぎないよう、1 分は前の値を返す
const TOOL = {
  name: "get_usage",
  description: "Claude Code の5時間制限と週間制限の使用率（%）とリセット時刻（epoch ms）を返す。引数なし、読み取りだけ。",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
};

function runClaude() {
  const dirs = [path.join(os.homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin"];
  return new Promise((ok, ng) => {
    // --max-budget-usd は、/usage が質問として送られてしまう版での保険
    const child = execFile("claude",
      ["-p", "/usage", "--output-format", "json", "--no-session-persistence", "--safe-mode", "--max-budget-usd", "0.01"],
      { cwd: os.tmpdir(), timeout: 30e3, env: { ...process.env, PATH: [...dirs, process.env.PATH || ""].join(":") } },
      (e, stdout) => {
        if (stdout) return ok(stdout);
        ng(new Error(e && e.code === "ENOENT" ? "claude コマンドが見つかりません" : "claude から使用量を読めませんでした"));
      });
    child.stdin.end();
  });
}

function createHandler({ run = runClaude, now = Date.now } = {}) {
  let last = null, pending = null;
  async function usage() {
    if (last && now() - last.readAt < KEEP) return last;
    pending ??= (async () => (last = { ...parseUsage(await run(), now()), readAt: now() }))().finally(() => { pending = null; });
    return pending;
  }
  return async function handle(msg) {
    const { id, method, params = {} } = msg || {};
    if (id === undefined) return null; // 通知には答えない
    const reply = (result) => ({ jsonrpc: "2.0", id, result });
    const fail = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
    switch (method) {
      case "initialize":
        return reply({
          protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0],
          capabilities: { tools: {} }, serverInfo: { name: "claude-usage", version: "1.0.0" },
        });
      case "ping": return reply({});
      case "tools/list": return reply({ tools: [TOOL] });
      case "tools/call":
        if (params.name !== TOOL.name) return fail(-32602, "知らないツールです");
        try {
          const u = await usage();
          return reply({ content: [{ type: "text", text: JSON.stringify(u) }], structuredContent: u });
        } catch (e) {
          return reply({ content: [{ type: "text", text: e.message }], isError: true });
        }
      default: return fail(-32601, "知らないメソッドです");
    }
  };
}

if (require.main === module) {
  const handle = createHandler();
  readline.createInterface({ input: process.stdin }).on("line", async (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch {
      return void process.stdout.write('{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"JSON を読めません"}}\n');
    }
    const res = await handle(msg);
    if (res) process.stdout.write(JSON.stringify(res) + "\n");
  });
}
module.exports = { createHandler };
