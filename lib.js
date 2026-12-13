/* ============================================================
 * Atoms Demo — 纯函数库（无状态、无 DOM 依赖，可独立测试）
 * 内容：
 *   - 代码解析：extractCode / extractSummary
 *   - 版本 diff：fastDiff / diffLines / buildDiffRows
 * 以 window.AtomsLib 命名空间暴露，供 app.js 调用。
 * ============================================================ */
(function () {
  "use strict";

  function extractCode(raw) {
    const m = raw.match(/```html\s*([\s\S]*?)(```|$)/i);
    return (m ? m[1] : raw).trim();
  }

  function extractSummary(raw) {
    const pre = raw.split("```")[0].trim();
    return pre.slice(0, 120) || "已生成";
  }

  function fastDiff(A, B) {
    // O(n+m) 的公共前缀/后缀 diff，作为超大输入的退化策略
    const out = [];
    let i = 0;
    while (i < A.length && i < B.length && A[i] === B[i]) {
      out.push({ t: 0, s: A[i] });
      i++;
    }
    let aEnd = A.length - 1;
    let bEnd = B.length - 1;
    while (aEnd >= i && bEnd >= i && A[aEnd] === B[bEnd]) {
      aEnd--;
      bEnd--;
    }
    for (let k = i; k <= aEnd; k++) out.push({ t: -1, s: A[k] });
    for (let k = i; k <= bEnd; k++) out.push({ t: 1, s: B[k] });
    for (let k = aEnd + 1; k < A.length; k++) out.push({ t: 0, s: A[k] });
    return out;
  }

  function diffLines(oldText, newText) {
    const A = oldText.split("\n");
    const B = newText.split("\n");
    const n = A.length;
    const m = B.length;
    // 复杂度护栏：超大输入退化为 O(n+m) 快速 diff，避免 LCS 的 O(n*m) 内存/时间爆炸
    if (n * m > 4_000_000) return fastDiff(A, B);
    const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const out = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) {
        out.push({ t: 0, s: A[i] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        out.push({ t: -1, s: A[i] });
        i++;
      } else {
        out.push({ t: 1, s: B[j] });
        j++;
      }
    }
    while (i < n) out.push({ t: -1, s: A[i++] });
    while (j < m) out.push({ t: 1, s: B[j++] });
    return out;
  }

  function buildDiffRows(diff) {
    const rows = [];
    let added = 0;
    let removed = 0;
    let i = 0;
    const N = diff.length;
    while (i < N) {
      if (diff[i].t === 0) {
        let j = i;
        while (j < N && diff[j].t === 0) j++;
        const run = j - i;
        if (run > 8) {
          rows.push({ type: "skip", text: "… 中间 " + run + " 行未变化 …" });
        } else {
          for (let k = i; k < j; k++) rows.push({ type: "same", text: diff[k].s });
        }
        i = j;
      } else {
        const t = diff[i].t;
        rows.push({ type: t === 1 ? "add" : "del", text: diff[i].s });
        if (t === 1) added++;
        else removed++;
        i++;
      }
    }
    return { rows, added, removed };
  }

  function scoreApp(code) {
    // 启发式评分：零额外 API 调用，用于「赛马模式」多路结果择优。
    // 从完整性、持久化、交互、响应式、UI 质量、规模六个维度打分。
    if (!code || !code.trim()) return 0;
    let score = 0;
    if (/<!doctype html>/i.test(code)) score += 10;
    if (/<html/i.test(code)) score += 8;
    if (/<style/i.test(code)) score += 8;
    if (/<script/i.test(code)) score += 12;
    if (/localStorage|indexedDB/.test(code)) score += 18;
    const handlers = (code.match(/addEventListener|onclick|onsubmit|oninput|onchange|onkeydown/gi) || []).length;
    score += Math.min(handlers, 10) * 3;
    const controls = (code.match(/<input\b|<\/textarea>|<select\b|<button\b|<form\b/i) || []).length;
    score += Math.min(controls, 8) * 2;
    if (/viewport/i.test(code)) score += 5;
    if (/@media/.test(code)) score += 5;
    if (/flex|grid/.test(code)) score += 4;
    if (/--[a-z-]+\s*:/.test(code)) score += 5;
    if (/transition|animation|@keyframes|:hover/.test(code)) score += 4;
    const len = code.length;
    if (len > 3000) score += 6;
    else if (len > 1200) score += 4;
    else if (len < 300) score -= 10;
    return score;
  }

  window.AtomsLib = {
    extractCode,
    extractSummary,
    fastDiff,
    diffLines,
    buildDiffRows,
    scoreApp,
  };
})();
