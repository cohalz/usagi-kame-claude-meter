const test = require("node:test"), assert = require("node:assert/strict");
const U = require("../app/usage.js");
const now = Date.parse("2026-12-22T11:20:00+09:00");
const out = (result, extra = {}) => JSON.stringify({ local_command: "usage", result, ...extra });
const REAL = "You are currently using your subscription\n\nCurrent session: 11% used · 2h 30m of 5h · resets Dec 22 at 1:50pm (Asia/Tokyo)\nCurrent week (all models): 36% used · day 7 of 7 · resets Dec 23 at 12am (Asia/Tokyo)\nCurrent week (Fable): 0% used · resets Dec 23 at 12am (Asia/Tokyo)\n\nLast 24h\n  78%  Start fresh";

test("実際の出力から5時間と週間を読む", () => {
  assert.deepEqual(U.parseUsage(out(REAL), now), {
    five: { used: 11, resetsAt: Date.parse("2026-12-22T13:50:00+09:00") },
    week: { used: 36, resetsAt: Date.parse("2026-12-23T00:00:00+09:00") },
  });
});
test("年またぎ・日付なし・12pm・夏時間のリセット時刻", () => {
  const p = (s, n) => U.parseReset("resets " + s, Date.parse(n));
  assert.equal(p("Jan 2 at 12am (Asia/Tokyo)", "2026-12-30T00:00:00Z"), Date.parse("2027-01-02T00:00:00+09:00"));
  assert.equal(p("1am (Asia/Tokyo)", "2026-12-22T22:00:00+09:00"), Date.parse("2026-12-23T01:00:00+09:00"));
  assert.equal(p("Dec 22 at 12pm (UTC)", "2026-12-22T09:00:00Z"), Date.parse("2026-12-22T12:00:00Z"));
  assert.equal(p("Jul 1 at 3pm (America/New_York)", "2026-07-01T12:00:00Z"), Date.parse("2026-07-01T19:00:00Z"));
});
test("位置は使った割合と過ぎた割合になる", () => {
  const u = U.parseUsage(out(REAL), now), r = U.race("five", u.five, now);
  assert.equal(r.rabbit, 0.11);
  assert.equal(r.turtle, 0.5);
  assert.deepEqual(U.verdict(r), { tone: "ok", text: "余裕 39pt" });
  assert.ok(Math.abs(U.race("week", u.week, now).turtle - 0.9246) < 1e-3);
});
test("使いすぎ・上限・リセット後・開始前", () => {
  const at = (used, h) => U.verdict(U.race("five", { used, resetsAt: h === null ? null : now + h * 3600e3 }, now)).text;
  assert.equal(at(62, 2.5), "使いすぎ 12pt");
  assert.equal(at(51, 2.5), "ちょうどよい");
  assert.equal(at(100, 1), "上限に到達");
  assert.equal(at(80, -1), "リセット済み");
  assert.equal(at(0, null), "スタート前");
});
test("読めない出力はエラーにし、質問として送られた場合は止める", () => {
  assert.throws(() => U.parseUsage("oops", now));
  assert.throws(() => U.parseUsage(out("nothing"), now));
  assert.throws(() => U.parseUsage(JSON.stringify({ result: REAL }), now), (e) => e.fatal === true);
});
test("残り時間の表記", () => {
  assert.equal(U.duration(149 * 60e3), "2時間29分");
  assert.equal(U.duration(5 * 60e3), "5分");
  assert.equal(U.duration(50 * 3600e3), "2日2時間");
});
test("年をまたぐリセット日は年つきで書かれる", () => {
  const now = Date.parse("2026-12-30T18:50:00+09:00");
  const { week } = U.parseUsage(JSON.stringify({ local_command: "usage",
    result: "Current week (all models): 3% used · day 1 of 7 · resets Jan 6, 2027 at 12am (Asia/Tokyo)" }), now);
  assert.equal(week.resetsAt, Date.parse("2027-01-06T00:00:00+09:00"));
});
