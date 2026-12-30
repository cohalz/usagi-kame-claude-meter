// /usage の出力を読み、うさぎ（トークン）とかめ（時間）の位置を計算する。画面には触らない。
(function (root) {
  const HOUR = 3600e3;
  const SPAN = { five: 5 * HOUR, week: 7 * 24 * HOUR };
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // 時刻 ms を、タイムゾーン tz の壁時計の値に直す（値は UTC とみなした ms）
  function wallClock(ms, tz) {
    const p = {};
    for (const { type, value } of new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric", second: "numeric",
    }).formatToParts(ms)) p[type] = +value;
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  function fromWallClock(wall, tz) {
    let ms = wall;
    for (let i = 0; i < 2; i++) ms += wall - wallClock(ms, tz); // 夏時間の境目のため 2 回寄せる
    return ms;
  }

  // "resets Dec 22 at 1:50pm (Asia/Tokyo)" を ms にする。年は書かれていなければ now に最も近い年を選ぶ（年をまたぐときは "Jan 6, 2027 at" と書かれる）
  function parseReset(line, now) {
    const m = line.match(/resets (?:([A-Z][a-z]{2}) (\d{1,2})(?:, (\d{4}))?(?:,| at) )?(\d{1,2})(?::(\d{2}))?(am|pm) \(([^)]+)\)/);
    if (!m) return null;
    const [, mon, day, year, h, min, ap, tz] = m;
    const today = new Date(wallClock(now, tz));
    const hour = (+h % 12) + (ap === "pm" ? 12 : 0);
    const at = (y, mo, d) => fromWallClock(Date.UTC(y, mo, d, hour, +(min || 0)), tz);
    if (mon) {
      const mo = MONTHS.indexOf(mon), y = today.getUTCFullYear();
      if (mo < 0) return null;
      if (year) return at(+year, mo, +day);
      return [y - 1, y, y + 1].map((v) => at(v, mo, +day))
        .reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a));
    }
    const t = at(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    return t < now - 60e3 ? at(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1) : t;
  }

  function parseUsage(stdout, now) {
    let json;
    try { json = JSON.parse(stdout); } catch { throw new Error("claude の出力を読めません"); }
    // 古い版などで /usage が普通の質問として送られた場合は、呼び出しを繰り返さないよう区別する
    if (json.local_command !== "usage") {
      throw Object.assign(new Error("この版の claude では /usage を読めません"), { fatal: true });
    }
    const lines = String(json.result).split("\n");
    const pick = (re) => {
      const line = lines.find((l) => re.test(l));
      const used = line && line.match(/([\d.]+)% used/);
      return used ? { used: +used[1], resetsAt: parseReset(line, now) } : null;
    };
    const five = pick(/^Current session:/), week = pick(/^Current week \(all models\):/);
    if (!five && !week) throw new Error("使用量の行が見つかりません");
    return { five, week };
  }

  // 使った割合と過ぎた割合を 0〜1 で返す。リセットを過ぎた値は古いので 0 に戻す
  function race(kind, limit, now) {
    if (!limit) return null;
    const { used, resetsAt } = limit;
    if (resetsAt === null) return { rabbit: used / 100, turtle: 0, leftMs: null, expired: false };
    const leftMs = resetsAt - now;
    if (leftMs <= 0) return { rabbit: 0, turtle: 0, leftMs: null, expired: true };
    return {
      rabbit: Math.min(1, Math.max(0, used / 100)),
      turtle: Math.min(1, Math.max(0, 1 - leftMs / SPAN[kind])),
      leftMs, expired: false,
    };
  }

  function verdict(r) {
    if (r.expired) return { tone: "ok", text: "リセット済み" };
    if (r.rabbit >= 1) return { tone: "over", text: "上限に到達" };
    if (r.leftMs === null) return { tone: "ok", text: "スタート前" };
    const d = Math.round(r.rabbit * 100) - Math.round(r.turtle * 100);
    if (d > 3) return { tone: "over", text: `使いすぎ ${d}pt` };
    if (d < -3) return { tone: "ok", text: `余裕 ${-d}pt` };
    return { tone: "even", text: "ちょうどよい" };
  }

  function duration(ms) {
    const m = Math.max(0, Math.ceil(ms / 60e3)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
    if (d) return `${d}日${h}時間`;
    return h ? `${h}時間${m % 60}分` : `${m}分`;
  }

  const api = { SPAN, parseReset, parseUsage, race, verdict, duration };
  if (typeof module === "object") module.exports = api; else root.Usage = api;
})(typeof window === "object" ? window : globalThis);
