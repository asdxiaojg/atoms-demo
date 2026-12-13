/* ============================================================
 * Atoms Demo — AI 应用生成器
 * 纯前端实现：BYOK 直连各 LLM 厂商 /chat/completions，
 * 流式生成单文件 HTML 应用，沙箱 iframe 预览，localStorage 持久化。
 * ============================================================ */

(() => {
  "use strict";

  /* 纯函数库：代码解析 + 版本 diff（见 lib.js，可独立测试） */
  const { extractCode, extractSummary, diffLines, buildDiffRows, scoreApp } =
    window.AtomsLib || {};

  /* ---------------- 常量与配置 ---------------- */

  const STORE = {
    settings: "atoms-demo:settings",
    projects: "atoms-demo:projects",
    activeId: "atoms-demo:activeProjectId",
    theme: "atoms-demo:theme",
    seedVersion: "atoms-demo:seedVersion",
  };

  const PROVIDERS = [
    {
      id: "openai",
      name: "OpenAI",
      baseUrl: "https://api.openai.com/v1",
      models: ["gpt-4o-mini", "gpt-4o", "gpt-4.1", "gpt-4.1-mini"],
      keyHint: "sk-...",
    },
    {
      id: "deepseek",
      name: "DeepSeek",
      baseUrl: "https://api.deepseek.com/v1",
      models: ["deepseek-chat", "deepseek-reasoner"],
      keyHint: "sk-...",
      note: "性价比高，适合日常生成",
    },
    {
      id: "moonshot",
      name: "月之暗面 Kimi",
      baseUrl: "https://api.moonshot.cn/v1",
      models: ["kimi-k2-0905-preview", "moonshot-v1-32k", "moonshot-v1-128k"],
      keyHint: "sk-...",
    },
    {
      id: "dashscope",
      name: "阿里云百炼（通义千问）",
      baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      models: ["qwen-plus", "qwen-max", "qwen-turbo", "qwen3-coder-plus"],
      keyHint: "sk-...",
    },
    {
      id: "zhipu",
      name: "智谱 GLM",
      baseUrl: "https://open.bigmodel.cn/api/paas/v4",
      models: ["glm-4.6", "glm-4-plus", "glm-4-flash"],
      keyHint: "形如 xxx.yyy",
    },
    {
      id: "siliconflow",
      name: "硅基流动 SiliconFlow",
      baseUrl: "https://api.siliconflow.cn/v1",
      models: ["deepseek-ai/DeepSeek-V3", "Qwen/Qwen2.5-72B-Instruct", "zai-org/GLM-4.6"],
      keyHint: "sk-...",
      note: "聚合多家开源模型，有免费额度",
    },
    {
      id: "openrouter",
      name: "OpenRouter",
      baseUrl: "https://openrouter.ai/api/v1",
      models: [
        "anthropic/claude-sonnet-4.5",
        "openai/gpt-4o-mini",
        "google/gemini-2.5-pro",
        "deepseek/deepseek-chat",
      ],
      keyHint: "sk-or-...",
      note: "一个 Key 可调用 Claude、Gemini 等多家模型",
    },
    {
      id: "custom",
      name: "自定义（任何 OpenAI 兼容服务）",
      baseUrl: "",
      models: [],
      keyHint: "你的 API Key",
      note: "填写任何兼容 /chat/completions 的接口，需允许浏览器跨域",
    },
  ];

  const EXAMPLES = [
    "带分类和图表的个人记账本",
    "番茄钟 + 待办清单",
    "可玩的贪吃蛇小游戏",
    "咖啡店落地页，含菜单和预约表单",
  ];

  const RACE_STRATEGIES = [
    { name: "标准版", tag: "功能优先", directive: "忠实还原需求，功能完整、结构清晰、可用性优先。" },
    { name: "视觉版", tag: "视觉优先", directive: "视觉惊艳：精致的排版、配色、间距、圆角与过渡动效，界面美观大方。" },
    { name: "增强版", tag: "体验增强", directive: "在需求基础上额外增加实用的小功能与交互细节，让体验更完整、更惊喜。" },
  ];

  const SYSTEM_PROMPT = `你是资深前端工程师。根据用户需求生成一个完整、可直接运行的单文件 HTML 应用。
规则：
1. 只输出一个 \`\`\`html 代码块，前面可以有一句中文说明（不超过 40 字）。
2. 所有 CSS/JS 内联；可通过 CDN 引入 Tailwind（https://cdn.tailwindcss.com）。
3. 功能必须真实可交互，数据用 localStorage 持久化，不要占位文字。
4. 界面美观、响应式、中文界面。
5. 修改请求时，基于给出的现有代码输出修改后的完整文件。`;

  const DEFAULT_SETTINGS = {
    provider: "siliconflow",
    apiKey: "",
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "deepseek-ai/DeepSeek-V3",
    demoMode: false,
  };

  /* ---------------- 状态 ---------------- */

  let state = {
    settings: loadSettings(),
    projects: loadProjects(),
    activeId: localStorage.getItem(STORE.activeId) || null,
  };

  let streamAbort = null;
  let isGenerating = false;

  /* ---------------- 工具函数 ---------------- */

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function $(id) {
    return document.getElementById(id);
  }

  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE.settings));
      return { ...DEFAULT_SETTINGS, ...(s || {}) };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function loadProjects() {
    try {
      const p = JSON.parse(localStorage.getItem(STORE.projects));
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  }

  function saveSettings() {
    localStorage.setItem(STORE.settings, JSON.stringify(state.settings));
  }

  function saveProjects() {
    localStorage.setItem(STORE.projects, JSON.stringify(state.projects));
  }

  function getActiveProject() {
    return state.projects.find((p) => p.id === state.activeId) || null;
  }

  function getCurrentVersion(project) {
    if (!project) return null;
    return project.versions.find((v) => v.id === project.currentVersionId) || null;
  }

  function newProject(prompt) {
    return {
      id: uid(),
      name: (prompt || "未命名").trim().slice(0, 30) || "未命名",
      prompt: (prompt || "").trim(),
      versions: [],
      currentVersionId: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  async function readError(res) {
    try {
      const j = await res.json();
      return j.error?.message || j.message || `请求失败（${res.status}）`;
    } catch {
      return `请求失败（${res.status}）`;
    }
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  /* ---------------- LLM 流式调用（BYOK） ---------------- */

  async function streamChat(settings, messages, signal, onChunk) {
    const baseUrl = (settings.baseUrl || "").trim().replace(/\/+$/, "");
    if (!baseUrl) throw new Error("请先填写 Base URL");

    let res;
    try {
      res = await fetch(baseUrl + "/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + (settings.apiKey || "").trim(),
        },
        body: JSON.stringify({
          model: (settings.model || "").trim(),
          messages,
          stream: true,
        }),
        signal,
      });
    } catch (e) {
      if (e.name === "AbortError") throw e;
      throw new Error("无法连接到接口地址，请检查网络或 Base URL（需支持浏览器跨域访问）");
    }

    if (!res.ok || !res.body) throw new Error(await readError(res));

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith("data:")) continue;
        const payload = t.slice(5).trim();
        if (payload === "[DONE]") return;
        try {
          const json = JSON.parse(payload);
          const delta = json.choices?.[0]?.delta?.content ?? "";
          if (delta) onChunk(delta);
        } catch {
          /* 忽略非 JSON 行 */
        }
      }
    }
    // 流结束时，flush 解码器残留并处理 buffer 中可能残留的最后一行（避免丢失末尾 delta）
    buffer += decoder.decode();
    const lastLine = buffer.trim();
    if (lastLine.startsWith("data:")) {
      const payload = lastLine.slice(5).trim();
      if (payload && payload !== "[DONE]") {
        try {
          const json = JSON.parse(payload);
          const delta = json.choices?.[0]?.delta?.content ?? "";
          if (delta) onChunk(delta);
        } catch {
          /* 忽略非 JSON 行 */
        }
      }
    }
  }

  async function testConnection(settings) {
    const baseUrl = (settings.baseUrl || "").trim().replace(/\/+$/, "");
    if (!baseUrl) throw new Error("请先填写 Base URL");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(baseUrl + "/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + (settings.apiKey || "").trim(),
        },
        body: JSON.stringify({
          model: (settings.model || "").trim(),
          messages: [{ role: "user", content: "ping" }],
          max_tokens: 1,
        }),
        signal: controller.signal,
      }).catch((e) => {
        if (e.name === "AbortError") throw new Error("连接超时，请检查网络或 Base URL");
        throw new Error("无法连接到接口地址，请检查网络或 Base URL");
      });
      if (!res.ok) throw new Error(await readError(res));
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------------- 演示模式（模拟流式生成） ---------------- */

  function buildMockApp(prompt, storageKey, variant) {
    const title = (prompt || "我的应用").replace(/[<>&"]/g, "").slice(0, 24) || "我的应用";
    const storage = "atoms-mock-" + (storageKey || "default");
    const KEY = JSON.stringify(storage);
    const TV = ':root{--bg:#0f1216;--text:#e8eaed;--card:#161a20;--border:#23272e;--input:#0f1216;--accent:#0fdc78;--accent-ink:#04130a;--muted:#6b7480;--danger:#f87454}:root[data-theme="light"]{--bg:#f5f6f8;--text:#1a1c1e;--card:#fff;--border:#e2e4e8;--input:#fff;--accent:#0ab861;--accent-ink:#fff;--muted:#8a929c;--danger:#f87454}';
    if (variant === 1) return visualApp(title, storage, KEY, TV);
    if (variant === 2) return enhancedApp(title, storage, KEY, TV);
    return basicApp(title, storage, KEY, TV);
  }

  function basicApp(title, storage, KEY, TV) {
    return `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>
${TV}
*{box-sizing:border-box;margin:0}
body{font-family:system-ui,-apple-system,"PingFang SC",sans-serif;background:var(--bg);color:var(--text);padding:24px;max-width:520px;margin:0 auto}
h1{font-size:22px;margin-bottom:6px}
.sub{color:var(--muted);font-size:13px;margin-bottom:20px}
.card{background:var(--card);border-radius:14px;padding:18px;margin-bottom:14px}
form{display:flex;gap:8px}
input{flex:1;padding:10px 12px;border:1px solid var(--border);border-radius:8px;background:var(--input);color:var(--text);font-size:14px}
button{background:var(--accent);color:var(--accent-ink);border:none;border-radius:8px;padding:10px 16px;font-weight:600;cursor:pointer}
ul{list-style:none;padding:0}
li{display:flex;justify-content:space-between;align-items:center;padding:11px 2px;border-bottom:1px solid var(--border)}
.del{background:none;border:none;color:var(--danger);cursor:pointer;font-size:14px}
.empty{color:var(--muted);font-size:13px}
</style>
</head>
<body>
<h1>💡 ${title}</h1>
<div class="sub">演示模式生成的示例应用，配置 API Key 后可生成真实应用。</div>
<div class="card"><form id="f"><input id="i" placeholder="记录一条想法"><button type="submit">添加</button></form></div>
<ul id="l"></ul>
<script>
var KEY=${KEY};
var notes=JSON.parse(localStorage.getItem(KEY)||'[]');
function render(){
  var ul=document.getElementById('l');
  ul.innerHTML='';
  if(!notes.length){ul.innerHTML='<div class="empty">还没有记录，添加一条吧</div>';return}
  var rev=notes.slice().reverse();
  rev.forEach(function(n,idx){
    var oi=notes.length-1-idx;
    var li=document.createElement('li');
    li.innerHTML='<span>'+n+'</span><button class="del" data-i="'+oi+'">✕</button>';
    ul.appendChild(li);
  });
  document.querySelectorAll('.del').forEach(function(b){b.onclick=function(){notes.splice(Number(b.dataset.i),1);localStorage.setItem(KEY,JSON.stringify(notes));render()}});
}
document.getElementById('f').onsubmit=function(e){e.preventDefault();var v=document.getElementById('i').value.trim();if(v){notes.push(v);localStorage.setItem(KEY,JSON.stringify(notes));this.reset();render()}};
render();
</script>
</body>
</html>`;
  }

  function visualApp(title, storage, KEY, TV) {
    return `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>
${TV}
*{box-sizing:border-box;margin:0}
body{font-family:system-ui,-apple-system,"PingFang SC",sans-serif;background:linear-gradient(135deg,var(--bg),var(--card));color:var(--text);padding:24px;max-width:520px;margin:0 auto;min-height:100vh}
h1{font-size:24px;margin-bottom:6px;background:linear-gradient(90deg,var(--accent),#6ee7ff);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.sub{color:var(--muted);font-size:13px;margin-bottom:20px}
.card{background:var(--card);border-radius:16px;padding:18px;margin-bottom:14px;box-shadow:0 8px 24px rgba(0,0,0,.18);transition:transform .2s ease,box-shadow .2s ease}
.card:hover{transform:translateY(-2px);box-shadow:0 12px 30px rgba(0,0,0,.24)}
form{display:flex;gap:8px}
input{flex:1;padding:11px 14px;border:1px solid var(--border);border-radius:10px;background:var(--input);color:var(--text);font-size:14px;transition:border-color .2s}
input:focus{outline:none;border-color:var(--accent)}
button{background:linear-gradient(135deg,var(--accent),#34d399);color:var(--accent-ink);border:none;border-radius:10px;padding:11px 18px;font-weight:600;cursor:pointer;transition:transform .15s ease}
button:hover{transform:scale(1.05)}
ul{list-style:none;padding:0}
li{display:flex;justify-content:space-between;align-items:center;padding:12px 4px;border-bottom:1px solid var(--border);animation:fadein .3s ease}
.del{background:none;border:none;color:var(--danger);cursor:pointer;font-size:14px;transition:transform .15s}
.del:hover{transform:scale(1.2)}
.empty{color:var(--muted);font-size:13px}
@keyframes fadein{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
</style>
</head>
<body>
<h1>✨ ${title}</h1>
<div class="sub">视觉版 · 演示模式生成的示例应用</div>
<div class="card"><form id="f"><input id="i" placeholder="记录一条想法"><button type="submit">添加</button></form></div>
<ul id="l"></ul>
<script>
var KEY=${KEY};
var notes=JSON.parse(localStorage.getItem(KEY)||'[]');
function render(){
  var ul=document.getElementById('l');
  ul.innerHTML='';
  if(!notes.length){ul.innerHTML='<div class="empty">还没有记录，添加一条吧 ✨</div>';return}
  var rev=notes.slice().reverse();
  rev.forEach(function(n,idx){
    var oi=notes.length-1-idx;
    var li=document.createElement('li');
    li.innerHTML='<span>'+n+'</span><button class="del" data-i="'+oi+'">✕</button>';
    ul.appendChild(li);
  });
  document.querySelectorAll('.del').forEach(function(b){b.onclick=function(){notes.splice(Number(b.dataset.i),1);localStorage.setItem(KEY,JSON.stringify(notes));render()}});
}
document.getElementById('f').onsubmit=function(e){e.preventDefault();var v=document.getElementById('i').value.trim();if(v){notes.push(v);localStorage.setItem(KEY,JSON.stringify(notes));this.reset();render()}};
render();
</script>
</body>
</html>`;
  }

  function enhancedApp(title, storage, KEY, TV) {
    return `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>
${TV}
*{box-sizing:border-box;margin:0}
body{font-family:system-ui,-apple-system,"PingFang SC",sans-serif;background:var(--bg);color:var(--text);padding:24px;max-width:560px;margin:0 auto}
h1{font-size:22px;margin-bottom:6px}
.sub{color:var(--muted);font-size:13px;margin-bottom:20px}
.card{background:var(--card);border-radius:14px;padding:18px;margin-bottom:14px}
.stats{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
.bar{height:8px;background:var(--border);border-radius:4px;overflow:hidden;flex:1;margin:0 12px}
.bar i{display:block;height:100%;background:var(--accent);transition:width .3s ease}
.count{font-size:13px;color:var(--muted);white-space:nowrap}
form{display:flex;gap:8px;flex-wrap:wrap}
input{flex:1;min-width:140px;padding:10px 12px;border:1px solid var(--border);border-radius:8px;background:var(--input);color:var(--text);font-size:14px}
select{padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--input);color:var(--text);font-size:14px}
button{background:var(--accent);color:var(--accent-ink);border:none;border-radius:8px;padding:10px 16px;font-weight:600;cursor:pointer}
ul{list-style:none;padding:0}
li{display:flex;align-items:center;gap:10px;padding:11px 2px;border-bottom:1px solid var(--border)}
li input[type=checkbox]{flex:0 0 auto}
li .txt{flex:1;font-size:14px}
li .tag{font-size:11px;color:var(--muted);background:var(--input);border:1px solid var(--border);border-radius:20px;padding:2px 8px;white-space:nowrap}
li.done .txt{text-decoration:line-through;color:var(--muted)}
.del{background:none;border:none;color:var(--danger);cursor:pointer;font-size:14px}
.empty{color:var(--muted);font-size:13px}
</style>
</head>
<body>
<h1>🚀 ${title}</h1>
<div class="sub">增强版 · 演示模式生成的示例应用（含分类与完成统计）</div>
<div class="card">
  <div class="stats"><span class="count" id="c">0/0 已完成</span><div class="bar"><i id="b"></i></div></div>
  <form id="f">
    <input id="i" placeholder="记录一条待办">
    <select id="t"><option>工作</option><option>生活</option><option>学习</option></select>
    <button type="submit">添加</button>
  </form>
</div>
<ul id="l"></ul>
<script>
var KEY=${KEY};
var items=JSON.parse(localStorage.getItem(KEY)||'[]');
function save(){localStorage.setItem(KEY,JSON.stringify(items))}
function render(){
  var ul=document.getElementById('l');ul.innerHTML='';
  var done=items.filter(function(x){return x.done}).length;
  document.getElementById('c').textContent=done+'/'+items.length+' 已完成';
  document.getElementById('b').style.width=(items.length?(done/items.length*100):0)+'%';
  if(!items.length){ul.innerHTML='<div class="empty">还没有待办，添加一条吧</div>';return}
  var rev=items.slice().reverse();
  rev.forEach(function(it,idx){
    var oi=items.length-1-idx;
    var li=document.createElement('li');
    li.className=it.done?'done':'';
    li.innerHTML='<input type="checkbox" data-i="'+oi+'"'+(it.done?' checked':'')+'><span class="txt">'+it.text+'</span><span class="tag">'+it.tag+'</span><button class="del" data-i="'+oi+'">✕</button>';
    ul.appendChild(li);
  });
  document.querySelectorAll('li input[type=checkbox]').forEach(function(c){c.onchange=function(){items[Number(c.dataset.i)].done=c.checked;save();render()}});
  document.querySelectorAll('.del').forEach(function(b){b.onclick=function(){items.splice(Number(b.dataset.i),1);save();render()}});
}
document.getElementById('f').onsubmit=function(e){e.preventDefault();var v=document.getElementById('i').value.trim();if(!v)return;items.push({text:v,tag:document.getElementById('t').value,done:false});save();this.reset();render()};
render();
</script>
</body>
</html>`;
  }

  function mockStreamChat(messages, signal, onChunk, storageKey, variant) {
    return new Promise((resolve, reject) => {
      const last = messages.filter((m) => m.role === "user").pop();
      let prompt = "";
      if (last) {
        const m =
          last.content.match(/修改需求：([\s\S]*)$/) || last.content.match(/^需求：([\s\S]*)$/);
        prompt = (m ? m[1] : last.content).trim();
      }
      const intro = "这是演示模式生成的示例应用。\n";
      const full = intro + "```html\n" + buildMockApp(prompt, storageKey, variant) + "\n```";
      let i = 0;
      const tick = () => {
        if (signal && signal.aborted) {
          const e = new Error("aborted");
          e.name = "AbortError";
          reject(e);
          return;
        }
        const n = Math.min(3 + Math.floor(Math.random() * 3), full.length - i);
        onChunk(full.slice(i, i + n));
        i += n;
        if (i >= full.length) {
          resolve();
          return;
        }
        setTimeout(tick, 10 + Math.random() * 18);
      };
      setTimeout(tick, 250);
    });
  }

  /* ---------------- 生成主流程 ---------------- */

  async function generate(promptText, { isIteration = false } = {}) {
    const prompt = (promptText || "").trim();
    if (!prompt) {
      toast("请先输入需求描述");
      return;
    }
    if (isGenerating) {
      toast("正在生成中，请稍候…");
      return;
    }

    const useDemo = !!state.settings.demoMode || !state.settings.apiKey;
    if (useDemo) {
      toast("演示模式：模拟流式生成（配置 API Key 后生成真实应用）");
    }

    // 确保有活动项目
    let project = getActiveProject();
    if (!project) {
      project = newProject(prompt);
      state.projects.unshift(project);
      state.activeId = project.id;
      localStorage.setItem(STORE.activeId, project.id);
      saveProjects();
      renderProjects();
      $("topbar-title").textContent = project.name;
    }

    const existing = getCurrentVersion(project);
    // 新项目首次生成时，清掉上一个项目残留的预览，避免示例页停留再跳转
    if (!existing) clearPreview();
    const userContent = existing
      ? `现有代码：\n\`\`\`html\n${existing.code}\n\`\`\`\n\n修改需求：${prompt}`
      : `需求：${prompt}`;
    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userContent },
    ];

    switchToWorkspace();
    appendMessage("user", prompt);

    const streamingMsg = appendMessage("assistant", "", true);

    isGenerating = true;
    setGeneratingUI(true);

    const controller = new AbortController();
    streamAbort = controller;

    let raw = "";
    const onChunk = (delta) => {
      raw += delta;
      const preview = raw.split("```")[0].trim();
      streamingMsg.textContent = preview || "正在生成…";
      streamingMsg.scrollIntoView({ block: "end" });
    };
    try {
      if (useDemo) {
        await mockStreamChat(messages, controller.signal, onChunk, project.id);
      } else {
        await streamChat(state.settings, messages, controller.signal, onChunk);
      }
    } catch (e) {
      const aborted = e.name === "AbortError";
      streamingMsg.textContent = aborted ? "已停止生成。" : "生成失败：" + e.message;
      streamingMsg.classList.remove("streaming");
      streamingMsg.classList.add("summary");
      // 迭代失败（项目仍有版本）时工作区可见，提供一键重试
      if (!aborted && project && project.versions.length !== 0) {
        addRetryButton(streamingMsg, prompt, isIteration);
      }
      // 新建项目首轮失败会被清理并清空对话，用 toast 保留错误提示
      if (!aborted && project && project.versions.length === 0) {
        toast("生成失败：" + e.message);
      }
      // 若本次新建的项目尚未生成任何版本，则清理掉，避免残留空项目
      cleanupEmptyProject(project, prompt);
      setGeneratingUI(false);
      isGenerating = false;
      streamAbort = null;
      return;
    }

    streamAbort = null;

    const code = extractCode(raw);
    const summary = extractSummary(raw);

    if (!code) {
      streamingMsg.textContent = "未能解析出有效的 HTML 代码，请重试。";
      streamingMsg.classList.remove("streaming");
      streamingMsg.classList.add("summary");
      if (project && project.versions.length !== 0) {
        addRetryButton(streamingMsg, prompt, isIteration);
      }
      // 新建项目解析失败同样会被清理，用 toast 保留提示
      if (project && project.versions.length === 0) {
        toast("未能解析出有效的 HTML 代码，请重试。");
      }
      cleanupEmptyProject(project, prompt);
      setGeneratingUI(false);
      isGenerating = false;
      return;
    }

    // 保存版本
    const version = {
      id: uid(),
      instruction: prompt,
      code,
      summary,
      createdAt: Date.now(),
    };
    project.versions.push(version);
    project.currentVersionId = version.id;
    project.updatedAt = Date.now();
    if (!isIteration) project.name = prompt.slice(0, 30) || project.name;
    saveProjects();

    // 收敛流式气泡为摘要（原始内容折叠，可展开查看）
    setAssistantSummary(streamingMsg, summary + "（已生成 v" + project.versions.length + "）", raw);

    renderVersion(version);
    renderVersions();
    renderProjects();
    setGeneratingUI(false);
    isGenerating = false;
  }

  /* ---------------- 赛马模式（多路并行生成 + 择优） ---------------- */

  function openRaceModal() {
    $("race-modal").classList.remove("hidden");
  }

  function closeRaceModal() {
    $("race-modal").classList.add("hidden");
  }

  function renderRacePreview(code) {
    const frame = $("race-preview-frame");
    const theme = document.documentElement.getAttribute("data-theme") || "dark";
    frame.srcdoc = code.replace(/<html([^>]*)>/i, '<html$1 data-theme="' + theme + '">');
  }

  async function raceGenerate(prompt, lanes) {
    if (!prompt.trim()) {
      toast("请先输入需求描述");
      return;
    }
    if (isGenerating) {
      toast("正在生成中，请稍候…");
      return;
    }

    const useDemo = !!state.settings.demoMode || !state.settings.apiKey;
    if (useDemo) toast("演示模式：赛马为模拟并行生成");

    let project = getActiveProject();
    if (!project) {
      project = newProject(prompt);
      state.projects.unshift(project);
      state.activeId = project.id;
      localStorage.setItem(STORE.activeId, project.id);
      saveProjects();
      renderProjects();
      $("topbar-title").textContent = project.name;
    }

    const existing = getCurrentVersion(project);
    if (!existing) clearPreview();
    const base = existing
      ? `现有代码：\n\`\`\`html\n${existing.code}\n\`\`\`\n\n修改需求：${prompt}`
      : `需求：${prompt}`;

    switchToWorkspace();
    appendMessage("user", prompt);

    const strategies = RACE_STRATEGIES.slice(0, lanes);

    // 赛马进度面板
    const board = document.createElement("div");
    board.className = "race-board";
    const laneEls = strategies.map((s) => {
      const lane = document.createElement("div");
      lane.className = "race-lane";
      lane.innerHTML =
        '<div class="race-lane-head"><span class="race-lane-name">' +
        s.name +
        '</span><span class="race-lane-status">准备中…</span></div>';
      board.appendChild(lane);
      return lane;
    });
    $("chat-messages").appendChild(board);
    board.scrollIntoView({ block: "end" });

    isGenerating = true;
    setGeneratingUI(true);
    const controller = new AbortController();
    streamAbort = controller;

    const results = [];
    let aborted = false;
    await Promise.all(
      strategies.map(async (s, idx) => {
        const lane = laneEls[idx];
        const status = lane.querySelector(".race-lane-status");
        const messages = [
          { role: "system", content: SYSTEM_PROMPT + "\n本次生成风格要求：" + s.directive },
          { role: "user", content: base },
        ];
        let raw = "";
        status.textContent = "生成中…";
        const onChunk = (delta) => {
          raw += delta;
        };
        try {
          if (useDemo) {
            await mockStreamChat(messages, controller.signal, onChunk, project.id + "-race-" + idx, idx);
          } else {
            await streamChat(state.settings, messages, controller.signal, onChunk);
          }
        } catch (e) {
          if (e.name === "AbortError") aborted = true;
          status.textContent = e.name === "AbortError" ? "已停止" : "失败";
          lane.classList.add("failed");
          results.push({ code: "", summary: "", score: -1, strategy: s });
          return;
        }
        const code = extractCode(raw);
        if (!code) {
          status.textContent = "未解析出代码";
          lane.classList.add("failed");
          results.push({ code: "", summary: "", score: -1, strategy: s });
          return;
        }
        const score = scoreApp(code);
        status.textContent = "✓ " + score + " 分";
        lane.classList.add("done");
        results.push({ code, summary: extractSummary(raw), score, strategy: s });
      })
    );

    streamAbort = null;
    setGeneratingUI(false);
    isGenerating = false;

    const ok = results.filter((r) => r.score >= 0).sort((a, b) => b.score - a.score);
    if (!ok.length) {
      const failMsg = aborted ? "已停止生成。" : "赛马生成失败，请重试。";
      appendMessage("assistant", failMsg);
      // 新建项目赛马失败会被清理并清空对话，用 toast 保留错误提示
      if (!aborted && project && project.versions.length === 0) {
        toast("赛马生成失败，请重试。");
      }
      cleanupEmptyProject(project, prompt);
      return;
    }
    showRaceResult(project, ok, prompt);
  }

  function showRaceResult(project, candidates, prompt) {
    let selected = candidates[0];
    const list = $("race-results");

    function renderCards() {
      list.innerHTML = "";
      candidates.forEach((c) => {
        const card = document.createElement("div");
        card.className = "race-card" + (c === selected ? " active" : "");

        const head = document.createElement("div");
        head.className = "race-card-head";
        const name = document.createElement("span");
        name.className = "race-card-name";
        name.textContent = c.strategy.name;
        const score = document.createElement("span");
        score.className = "race-card-score";
        score.textContent = c.score + " 分";
        head.appendChild(name);
        head.appendChild(score);

        const summary = document.createElement("p");
        summary.className = "race-card-summary";
        summary.textContent = c.summary || "已生成";

        card.appendChild(head);
        card.appendChild(summary);
        card.onclick = () => {
          selected = c;
          renderRacePreview(c.code);
          renderCards();
        };
        list.appendChild(card);
      });
      renderRacePreview(selected.code);
    }

    renderCards();

    $("btn-race-confirm").onclick = () => {
      const version = {
        id: uid(),
        instruction: prompt,
        code: selected.code,
        summary: selected.strategy.name + " · " + (selected.summary || "已生成"),
        createdAt: Date.now(),
      };
      project.versions.push(version);
      project.currentVersionId = version.id;
      project.updatedAt = Date.now();
      saveProjects();
      renderVersion(version);
      renderVersions();
      renderProjects();
      closeRaceModal();
      appendMessage("assistant", "已采用「" + selected.strategy.name + "」生成的应用，当前共 " + project.versions.length + " 个版本。");
      toast("已采用「" + selected.strategy.name + "」版本");
    };
    openRaceModal();
  }

  /* ---------------- 渲染 ---------------- */

  function renderProjects() {
    const list = $("project-list");
    list.innerHTML = "";
    if (!state.projects.length) {
      const empty = document.createElement("div");
      empty.className = "field-note";
      empty.style.padding = "8px 12px";
      empty.textContent = "暂无项目";
      list.appendChild(empty);
      return;
    }
    for (const p of state.projects) {
      const item = document.createElement("div");
      item.className = "project-item" + (p.id === state.activeId ? " active" : "");

      const name = document.createElement("span");
      name.className = "p-name";
      name.textContent = p.name;
      name.title = p.name;

      const rename = document.createElement("button");
      rename.className = "p-del p-rename";
      rename.textContent = "✎";
      rename.title = "重命名";
      rename.addEventListener("click", (e) => {
        e.stopPropagation();
        startRename(item, name, p);
      });

      const del = document.createElement("button");
      del.className = "p-del";
      del.textContent = "✕";
      del.title = "删除项目";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteProject(p.id);
      });

      item.appendChild(name);
      item.appendChild(rename);
      item.appendChild(del);
      item.addEventListener("click", () => switchProject(p.id));
      list.appendChild(item);
    }
  }

  function startRename(item, nameEl, project) {
    const input = document.createElement("input");
    input.className = "rename-input";
    input.value = project.name;
    item.replaceChild(input, nameEl);
    input.focus();
    input.select();
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      const val = input.value.trim();
      if (save && val) {
        project.name = val;
        project.updatedAt = Date.now();
        saveProjects();
        if (state.activeId === project.id) {
          $("topbar-title").textContent = val;
        }
      }
      renderProjects();
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        finish(true);
      } else if (e.key === "Escape") {
        finish(false);
      }
    });
    input.addEventListener("blur", () => finish(true));
  }

  function renderVersions() {
    const project = getActiveProject();
    const sel = $("version-select");
    sel.innerHTML = "";
    if (!project || !project.versions.length) {
      const opt = document.createElement("option");
      opt.textContent = "无版本";
      sel.appendChild(opt);
      return;
    }
    // 最新在前
    for (let i = project.versions.length - 1; i >= 0; i--) {
      const v = project.versions[i];
      const opt = document.createElement("option");
      opt.value = v.id;
      opt.textContent = "v" + (i + 1) + " · " + (v.summary || v.instruction).slice(0, 20);
      opt.selected = v.id === project.currentVersionId;
      sel.appendChild(opt);
    }
  }

  function renderVersion(version) {
    if (!version) return;
    const frame = $("preview-frame");
    const theme = document.documentElement.getAttribute("data-theme") || "dark";
    frame.srcdoc = version.code.replace(/<html([^>]*)>/i, '<html$1 data-theme="' + theme + '">');
    $("code-content").textContent = version.code;
  }

  function clearPreview() {
    $("preview-frame").srcdoc = "";
    $("code-content").textContent = "";
    const view = $("code-view");
    if (!view.classList.contains("hidden")) {
      view.classList.add("hidden");
      $("preview-frame").style.display = "block";
      $("btn-code").style.color = "";
    }
  }

  function cleanupEmptyProject(project, prompt) {
    if (!project || project.versions.length !== 0) return;
    state.projects = state.projects.filter((p) => p.id !== project.id);
    if (state.activeId === project.id) {
      state.activeId = null;
      localStorage.removeItem(STORE.activeId);
    }
    saveProjects();
    renderProjects();
    clearChat();
    $("hero-prompt").value = prompt || "";
    switchToHero();
  }

  function rollbackVersion() {
    const project = getActiveProject();
    if (!project || !project.versions.length) return;
    const cur = getCurrentVersion(project);
    const idx = project.versions.indexOf(cur);
    const target = project.versions[idx - 1];
    if (!target) {
      toast("已是最早版本");
      return;
    }
    project.currentVersionId = target.id;
    saveProjects();
    renderVersion(target);
    renderVersions();
    toast("已回滚到 v" + idx);
  }

  function appendMessage(role, text, streaming = false) {
    const wrap = $("chat-messages");
    const msg = document.createElement("div");
    msg.className = "msg " + role;

    const roleLabel = document.createElement("div");
    roleLabel.className = "role";
    roleLabel.textContent = role === "user" ? "你" : "AI";

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    if (streaming) bubble.classList.add("streaming");
    bubble.textContent = text;

    msg.appendChild(roleLabel);
    msg.appendChild(bubble);
    wrap.appendChild(msg);
    msg.scrollIntoView({ block: "end" });
    return bubble;
  }

  // 将 AI 气泡收敛为「一句话摘要 + 可展开详情」
  function setAssistantSummary(bubble, summaryText, detailText) {
    bubble.textContent = "";
    bubble.classList.remove("streaming");
    bubble.classList.add("summary");

    const s = document.createElement("span");
    s.className = "msg-summary";
    s.textContent = summaryText;

    const toggle = document.createElement("button");
    toggle.className = "msg-toggle";
    toggle.type = "button";
    toggle.textContent = "查看详情";

    const detail = document.createElement("pre");
    detail.className = "msg-detail hidden";
    detail.textContent = detailText;

    toggle.addEventListener("click", () => {
      const opening = detail.classList.contains("hidden");
      detail.classList.toggle("hidden");
      toggle.textContent = opening ? "收起" : "查看详情";
    });

    bubble.appendChild(s);
    bubble.appendChild(toggle);
    bubble.appendChild(detail);
  }

  // 失败时在气泡内提供「重试」按钮，一键用相同提示词重新生成
  function addRetryButton(bubble, prompt, isIteration) {
    const btn = document.createElement("button");
    btn.className = "btn btn-ghost retry-btn";
    btn.type = "button";
    btn.textContent = "重试";
    btn.addEventListener("click", () => {
      generate(prompt, { isIteration });
    });
    bubble.appendChild(btn);
  }

  function clearChat() {
    $("chat-messages").innerHTML = "";
  }

  function renderChatForProject(project) {
    clearChat();
    if (!project) return;
    for (const v of project.versions) {
      appendMessage("user", v.instruction);
      const bubble = appendMessage("assistant", "");
      setAssistantSummary(bubble, v.summary + "（v" + (project.versions.indexOf(v) + 1) + "）", v.code);
    }
  }

  /* ---------------- 视图切换 ---------------- */

  function switchToWorkspace() {
    $("hero").classList.add("hidden");
    $("workspace").classList.remove("hidden");
  }

  function switchToHero() {
    $("workspace").classList.add("hidden");
    $("hero").classList.remove("hidden");
  }

  function switchProject(id) {
    if (isGenerating) {
      toast("正在生成中，请先停止");
      return;
    }
    state.activeId = id;
    localStorage.setItem(STORE.activeId, id);
    $("sidebar").classList.remove("open");
    $("sidebar-backdrop").classList.remove("show");
    const project = getActiveProject();
    $("topbar-title").textContent = project ? project.name : "Atoms Demo";
    renderProjects();
    renderVersions();
    if (project && project.versions.length) {
      renderChatForProject(project);
      renderVersion(getCurrentVersion(project));
      switchToWorkspace();
    } else {
      clearChat();
      switchToHero();
      if (project) $("hero-prompt").value = project.prompt || "";
    }
  }

  function deleteProject(id) {
    if (isGenerating) {
      toast("正在生成中，请先停止");
      return;
    }
    state.projects = state.projects.filter((p) => p.id !== id);
    if (state.activeId === id) {
      state.activeId = state.projects.length ? state.projects[0].id : null;
      localStorage.setItem(STORE.activeId, state.activeId || "");
    }
    saveProjects();
    renderProjects();
    if (state.activeId) {
      switchProject(state.activeId);
    } else {
      $("topbar-title").textContent = "Atoms Demo";
      clearChat();
      renderVersions();
      switchToHero();
    }
  }

  function newProjectAction() {
    if (isGenerating) {
      toast("正在生成中，请先停止");
      return;
    }
    state.activeId = null;
    localStorage.removeItem(STORE.activeId);
    $("sidebar").classList.remove("open");
    $("sidebar-backdrop").classList.remove("show");
    $("topbar-title").textContent = "Atoms Demo";
    renderProjects();
    clearChat();
    renderVersions();
    $("hero-prompt").value = "";
    switchToHero();
    $("hero-prompt").focus();
  }

  /* ---------------- 设置弹窗 ---------------- */

  function fillProviders() {
    const sel = $("set-provider");
    sel.innerHTML = "";
    for (const p of PROVIDERS) {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.name;
      sel.appendChild(opt);
    }
    sel.value = state.settings.provider || "openai";
  }

  function populateProviderHint(providerId) {
    const p = PROVIDERS.find((x) => x.id === providerId) || PROVIDERS[0];
    $("set-key-hint").textContent = p.note
      ? p.note + "（Key：" + p.keyHint + "）"
      : "Key 格式：" + p.keyHint;

    const dl = $("set-model-list");
    dl.innerHTML = "";
    for (const m of p.models) {
      const opt = document.createElement("option");
      opt.value = m;
      dl.appendChild(opt);
    }
  }

  function openSettings() {
    fillProviders();
    $("set-demo").checked = !!state.settings.demoMode;
    $("set-apikey").value = state.settings.apiKey || "";
    $("set-baseurl").value = state.settings.baseUrl || "";
    $("set-model").value = state.settings.model || "";
    populateProviderHint(state.settings.provider);
    $("settings-modal").classList.remove("hidden");
  }

  function closeSettings() {
    $("settings-modal").classList.add("hidden");
  }

  function saveSettingsFromForm() {
    state.settings = {
      provider: $("set-provider").value,
      apiKey: $("set-apikey").value.trim(),
      baseUrl: $("set-baseurl").value.trim(),
      model: $("set-model").value.trim(),
      demoMode: $("set-demo").checked,
    };
    saveSettings();
    updateModelBadge();
    closeSettings();
    toast("设置已保存");
  }

  function updateModelBadge() {
    const badge = $("model-badge");
    if (state.settings.demoMode || !state.settings.apiKey) {
      badge.textContent = "演示模式";
      badge.classList.add("ready");
    } else if (state.settings.model) {
      badge.textContent = state.settings.model;
      badge.classList.add("ready");
    } else {
      badge.textContent = "未配置模型";
      badge.classList.remove("ready");
    }
  }

  /* ---------------- 主题 ---------------- */

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(STORE.theme, theme);
    $("btn-theme").textContent = theme === "dark" ? "🌙" : "☀️";
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute("data-theme");
    applyTheme(cur === "dark" ? "light" : "dark");
    const v = getCurrentVersion(getActiveProject());
    if (v) renderVersion(v);
  }

  /* ---------------- 导出 / 复制 / 全屏 ---------------- */

  function currentCode() {
    const project = getActiveProject();
    const v = getCurrentVersion(project);
    return v ? v.code : "";
  }

  function exportHTML() {
    const code = currentCode();
    if (!code) return;
    const blob = new Blob([code], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = (getActiveProject()?.name || "app") + ".html";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("已导出 HTML 文件");
  }

  function copyCode() {
    const code = currentCode();
    if (!code) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).then(
        () => toast("代码已复制"),
        () => fallbackCopy(code)
      );
    } else {
      fallbackCopy(code);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    toast("代码已复制");
  }

  function openFullscreen() {
    const frame = $("preview-frame");
    const view = $("code-view");
    // 全屏预览前，若代码视图打开则先切回预览
    if (!view.classList.contains("hidden")) {
      view.classList.add("hidden");
      frame.style.display = "block";
      $("btn-code").style.color = "";
    }
    const req =
      frame.requestFullscreen ||
      frame.webkitRequestFullscreen ||
      frame.mozRequestFullScreen;
    if (req) {
      req.call(frame).catch(() => toast("全屏失败，浏览器可能不支持"));
    }
  }

  function toggleCodeView() {
    const view = $("code-view");
    const frame = $("preview-frame");
    const show = view.classList.toggle("hidden");
    frame.style.display = show ? "block" : "none";
    $("btn-code").style.color = show ? "" : "var(--brand)";
  }

  function setGeneratingUI(on) {
    $("btn-generate").disabled = on;
    $("btn-iterate").disabled = on;
    $("btn-race").disabled = on;
    $("btn-stop").classList.toggle("hidden", !on);
  }

  function stopGeneration() {
    if (streamAbort) {
      streamAbort.abort();
      streamAbort = null;
    }
  }

  /* ---------------- 版本对比 ---------------- */

  function populateDiffSelects(project) {
    const from = $("diff-from");
    const to = $("diff-to");
    from.innerHTML = "";
    to.innerHTML = "";
    project.versions.forEach((v, idx) => {
      const label = "v" + (idx + 1) + " · " + (v.summary || v.instruction).slice(0, 16);
      const o1 = document.createElement("option");
      o1.value = v.id;
      o1.textContent = label;
      from.appendChild(o1);
      const o2 = document.createElement("option");
      o2.value = v.id;
      o2.textContent = label;
      to.appendChild(o2);
    });
    from.value = project.versions[project.versions.length - 2].id;
    to.value = project.versions[project.versions.length - 1].id;
  }

  function renderDiffView() {
    const project = getActiveProject();
    if (!project) return;
    const fromId = $("diff-from").value;
    const toId = $("diff-to").value;
    const fromV = project.versions.find((v) => v.id === fromId);
    const toV = project.versions.find((v) => v.id === toId);
    if (!fromV || !toV) return;
    const { rows, added, removed } = buildDiffRows(diffLines(fromV.code, toV.code));
    $("diff-stats").textContent = "+" + added + " / -" + removed + " 行变更";
    const view = $("diff-view");
    view.innerHTML = "";
    for (const r of rows) {
      const div = document.createElement("div");
      div.className = "diff-line " + r.type;
      const prefix = r.type === "add" ? "+ " : r.type === "del" ? "- " : "  ";
      div.textContent = prefix + r.text;
      view.appendChild(div);
    }
  }

  function renderTimeline(project) {
    const wrap = $("diff-timeline");
    wrap.innerHTML = "";
    if (!project || project.versions.length < 2) return;
    const fromId = $("diff-from").value;
    const toId = $("diff-to").value;
    project.versions.forEach((v, idx) => {
      if (idx > 0) {
        const conn = document.createElement("span");
        conn.className = "tl-connector";
        wrap.appendChild(conn);
      }
      const node = document.createElement("span");
      node.className = "tl-node";
      const dot = document.createElement("span");
      dot.className = "tl-dot";
      if (v.id === fromId) dot.classList.add("from");
      if (v.id === toId) dot.classList.add("to");
      dot.title = "v" + (idx + 1) + " · " + (v.summary || v.instruction).slice(0, 20);
      const label = document.createElement("span");
      label.className = "tl-label";
      label.textContent = "v" + (idx + 1);
      node.appendChild(dot);
      node.appendChild(label);
      node.addEventListener("click", () => {
        const toIdx = idx;
        const fromIdx = Math.max(0, toIdx - 1);
        $("diff-from").value = project.versions[fromIdx].id;
        $("diff-to").value = project.versions[toIdx].id;
        renderDiffView();
        renderTimeline(project);
      });
      wrap.appendChild(node);
    });
  }

  function openDiff() {
    const project = getActiveProject();
    if (!project || project.versions.length < 2) {
      toast("至少需要两个版本才能对比");
      return;
    }
    populateDiffSelects(project);
    $("diff-modal").classList.remove("hidden");
    renderDiffView();
    renderTimeline(project);
  }

  function closeDiff() {
    $("diff-modal").classList.add("hidden");
  }

  /* ---------------- 事件绑定 ---------------- */

  /* ---------------- 斜杠命令 ---------------- */

  const SLASH_COMMANDS = [
    { id: "export", label: "/导出", hint: "下载 HTML", run: () => exportHTML(), available: () => !!getCurrentVersion(getActiveProject()) },
    { id: "copy", label: "/复制", hint: "复制代码", run: () => copyCode(), available: () => !!getCurrentVersion(getActiveProject()) },
    { id: "fullscreen", label: "/全屏", hint: "全屏预览", run: () => openFullscreen(), available: () => !!getCurrentVersion(getActiveProject()) },
    { id: "code", label: "/代码", hint: "查看/隐藏代码", run: () => toggleCodeView(), available: () => !!getCurrentVersion(getActiveProject()) },
    { id: "diff", label: "/对比", hint: "版本对比", run: () => openDiff(), available: () => { const p = getActiveProject(); return !!(p && p.versions.length >= 2); } },
    { id: "rollback", label: "/回滚", hint: "回到上一版本", run: () => rollbackVersion(), available: () => { const p = getActiveProject(); if (!p) return false; const cur = getCurrentVersion(p); return !!cur && p.versions.indexOf(cur) > 0; } },
    { id: "theme", label: "/主题", hint: "切换深浅色", run: () => toggleTheme(), available: () => true },
  ];

  let slashTextarea = null;
  let slashHighlight = 0;
  let slashItems = [];

  function slashQuery(textarea) {
    const value = textarea.value;
    const cursor = textarea.selectionStart == null ? value.length : textarea.selectionStart;
    const before = value.slice(0, cursor);
    const idx = before.lastIndexOf("/");
    if (idx === -1) return null;
    const prev = before[idx - 1];
    if (prev && !/[\s\n]/.test(prev)) return null;
    const token = before.slice(idx + 1);
    if (/[\s\n]/.test(token)) return null;
    return { start: idx, query: token };
  }

  function closeSlashMenu() {
    $("slash-menu").classList.add("hidden");
    slashTextarea = null;
    slashItems = [];
  }

  function updateSlashHighlight() {
    $("slash-menu").querySelectorAll(".slash-item").forEach((el, i) => {
      el.classList.toggle("active", i === slashHighlight);
    });
  }

  function openSlashMenu(textarea, query) {
    slashItems = SLASH_COMMANDS.filter((c) => c.available() && c.label.toLowerCase().startsWith("/" + query.toLowerCase()));
    if (!slashItems.length) {
      closeSlashMenu();
      return;
    }
    slashTextarea = textarea;
    slashHighlight = 0;
    const menu = $("slash-menu");
    menu.innerHTML = "";
    const head = document.createElement("div");
    head.className = "slash-head";
    head.textContent = "命令";
    menu.appendChild(head);
    slashItems.forEach((c, i) => {
      const item = document.createElement("div");
      item.className = "slash-item";
      item.dataset.index = i;
      const label = document.createElement("span");
      label.className = "slash-label";
      label.textContent = c.label;
      const hint = document.createElement("span");
      hint.className = "slash-hint";
      hint.textContent = c.hint;
      item.appendChild(label);
      item.appendChild(hint);
      item.addEventListener("mousedown", (e) => {
        e.preventDefault();
        runSlash(Number(item.dataset.index));
      });
      menu.appendChild(item);
    });
    const rect = textarea.getBoundingClientRect();
    menu.style.top = rect.bottom + 6 + "px";
    menu.style.left = rect.left + "px";
    menu.classList.remove("hidden");
    updateSlashHighlight();
  }

  function runSlash(index) {
    const cmd = slashItems[index];
    const ta = slashTextarea;
    if (!cmd) return;
    closeSlashMenu();
    if (ta) {
      const st = slashQuery(ta);
      if (st) {
        let end = st.start;
        while (end < ta.value.length && !/[\s\n]/.test(ta.value[end])) end++;
        ta.value = ta.value.slice(0, st.start) + ta.value.slice(end);
        ta.selectionStart = ta.selectionEnd = st.start;
      }
      ta.focus();
    }
    cmd.run();
  }

  function handleSlashKeydown(textarea, e) {
    if (slashTextarea !== textarea) return false;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      slashHighlight = Math.min(slashHighlight + 1, slashItems.length - 1);
      updateSlashHighlight();
      return true;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      slashHighlight = Math.max(slashHighlight - 1, 0);
      updateSlashHighlight();
      return true;
    }
    if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      runSlash(slashHighlight);
      return true;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      closeSlashMenu();
      return true;
    }
    return false;
  }

  /* ---------------- 语音输入 ---------------- */

  const SpeechCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let speechTarget = null;
  let speechButton = null;

  function resetSpeech() {
    if (speechButton) {
      speechButton.classList.remove("listening");
    }
    recognition = null;
    speechTarget = null;
    speechButton = null;
  }

  function toggleSpeech(textarea, button) {
    if (!SpeechCtor) {
      toast("当前浏览器不支持语音输入（请用 Chrome）");
      return;
    }
    if (recognition) {
      recognition.stop();
      return;
    }
    recognition = new SpeechCtor();
    recognition.lang = "zh-CN";
    recognition.interimResults = true;
    recognition.continuous = false;
    speechTarget = textarea;
    speechButton = button;
    button.classList.add("listening");

    recognition.onresult = (e) => {
      let text = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        text += e.results[i][0].transcript;
      }
      speechTarget.value = text;
    };

    recognition.onend = resetSpeech;

    recognition.onerror = (e) => {
      if (e.error !== "aborted" && e.error !== "no-speech") {
        toast("语音识别失败：" + e.error);
      }
      resetSpeech();
    };

    try {
      recognition.start();
    } catch (err) {
      toast("无法启动语音识别");
      resetSpeech();
    }
  }

  function bindEvents() {
    $("btn-generate").addEventListener("click", () => {
      generate($("hero-prompt").value);
      $("hero-prompt").value = "";
    });

    $("btn-race").addEventListener("click", () => {
      const lanes = parseInt($("race-lanes").value, 10) || 3;
      raceGenerate($("hero-prompt").value, lanes);
      $("hero-prompt").value = "";
    });

    $("hero-prompt").addEventListener("keydown", (e) => {
      if (handleSlashKeydown($("hero-prompt"), e)) return;
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        $("btn-generate").click();
      }
    });
    $("hero-prompt").addEventListener("input", () => {
      const st = slashQuery($("hero-prompt"));
      st ? openSlashMenu($("hero-prompt"), st.query) : closeSlashMenu();
    });

    $("btn-iterate").addEventListener("click", () => {
      const v = $("chat-prompt").value;
      if (v.trim()) {
        generate(v, { isIteration: true });
        $("chat-prompt").value = "";
      }
    });

    $("chat-prompt").addEventListener("keydown", (e) => {
      if (handleSlashKeydown($("chat-prompt"), e)) return;
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        $("btn-iterate").click();
      }
    });
    $("chat-prompt").addEventListener("input", () => {
      const st = slashQuery($("chat-prompt"));
      st ? openSlashMenu($("chat-prompt"), st.query) : closeSlashMenu();
    });

    document.addEventListener("click", (e) => {
      if (slashTextarea && !$("slash-menu").contains(e.target) && e.target !== slashTextarea) {
        closeSlashMenu();
      }
    });
    // 滚动时关闭斜杠命令菜单，避免菜单与输入框错位
    window.addEventListener("scroll", closeSlashMenu, true);

    $("btn-mic-hero").addEventListener("click", () => toggleSpeech($("hero-prompt"), $("btn-mic-hero")));
    $("btn-mic-chat").addEventListener("click", () => toggleSpeech($("chat-prompt"), $("btn-mic-chat")));

    if (!SpeechCtor) {
      $("btn-mic-hero").disabled = true;
      $("btn-mic-chat").disabled = true;
      $("btn-mic-hero").title = "浏览器不支持语音输入";
      $("btn-mic-chat").title = "浏览器不支持语音输入";
    }

    $("version-select").addEventListener("change", (e) => {
      const project = getActiveProject();
      if (!project) return;
      const v = project.versions.find((x) => x.id === e.target.value);
      if (v) {
        project.currentVersionId = v.id;
        saveProjects();
        renderVersion(v);
        toast("已切换到 " + e.target.options[e.target.selectedIndex].textContent);
      }
    });

    $("btn-new-project").addEventListener("click", newProjectAction);
    $("btn-settings").addEventListener("click", openSettings);
    $("btn-close-settings").addEventListener("click", closeSettings);
    $("btn-save-settings").addEventListener("click", saveSettingsFromForm);
    $("btn-theme").addEventListener("click", toggleTheme);
    $("btn-menu").addEventListener("click", () => {
      $("sidebar").classList.toggle("open");
      $("sidebar-backdrop").classList.toggle("show");
    });
    $("sidebar-backdrop").addEventListener("click", () => {
      $("sidebar").classList.remove("open");
      $("sidebar-backdrop").classList.remove("show");
    });

    $("set-provider").addEventListener("change", (e) => {
      const p = PROVIDERS.find((x) => x.id === e.target.value) || PROVIDERS[0];
      populateProviderHint(e.target.value);
      $("set-baseurl").value = p.baseUrl;
      $("set-model").value = p.models[0] || "";
    });

    $("btn-test").addEventListener("click", async () => {
      const btn = $("btn-test");
      btn.disabled = true;
      btn.textContent = "测试中…";
      const tmp = {
        apiKey: $("set-apikey").value.trim(),
        baseUrl: $("set-baseurl").value.trim(),
        model: $("set-model").value.trim(),
      };
      try {
        await testConnection(tmp);
        toast("连接成功");
      } catch (e) {
        toast("连接失败：" + e.message);
      } finally {
        btn.disabled = false;
        btn.textContent = "测试连接";
      }
    });

    $("btn-export").addEventListener("click", exportHTML);
    $("btn-copy").addEventListener("click", copyCode);
    $("btn-fullscreen").addEventListener("click", openFullscreen);
    $("btn-code").addEventListener("click", toggleCodeView);
    $("btn-stop").addEventListener("click", stopGeneration);
    $("btn-diff").addEventListener("click", openDiff);
    $("btn-close-diff").addEventListener("click", closeDiff);
    $("btn-close-race").addEventListener("click", closeRaceModal);
    $("diff-from").addEventListener("change", () => { renderDiffView(); renderTimeline(getActiveProject()); });
    $("diff-to").addEventListener("change", () => { renderDiffView(); renderTimeline(getActiveProject()); });

    $("settings-modal").addEventListener("click", (e) => {
      if (e.target === $("settings-modal")) closeSettings();
    });

    $("diff-modal").addEventListener("click", (e) => {
      if (e.target === $("diff-modal")) closeDiff();
    });

    $("race-modal").addEventListener("click", (e) => {
      if (e.target === $("race-modal")) closeRaceModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeSettings();
        closeDiff();
        closeRaceModal();
      }
    });
  }

  function renderExamples() {
    const wrap = $("examples");
    wrap.innerHTML = "";
    for (const ex of EXAMPLES) {
      const chip = document.createElement("button");
      chip.className = "example-chip";
      chip.textContent = ex;
      chip.addEventListener("click", () => {
        $("hero-prompt").value = ex;
        $("hero-prompt").focus();
      });
      wrap.appendChild(chip);
    }
  }

  /* ---------------- 启动 ---------------- */

  function seedIfFirstRun() {
    const SEED_VERSION = "v2";
    try {
      // 版本一致则跳过，避免每次刷新都重建示例、覆盖用户的自建项目
      if (localStorage.getItem(STORE.seedVersion) === SEED_VERSION) return;
      if (!Array.isArray(window.SEED_PROJECTS) || !window.SEED_PROJECTS.length) return;

      // 读取现有项目，仅保留用户自建项目；旧版示例按名称识别后剔除
      let existing = [];
      try {
        existing = JSON.parse(localStorage.getItem(STORE.projects) || "[]");
      } catch {
        existing = [];
      }
      const seedNames = window.SEED_PROJECTS.map((p) => p.name);
      const userProjects = (Array.isArray(existing) ? existing : []).filter(
        (p) => !seedNames.includes(p.name)
      );

      const seedProjects = window.SEED_PROJECTS.map((p) => {
        const versions = (p.versions || []).map((v) => ({
          id: uid(),
          instruction: v.instruction || "示例",
          code: v.code || "",
          summary: v.summary || "已生成",
          createdAt: Date.now(),
        }));
        return {
          id: uid(),
          name: p.name || "示例",
          prompt: p.prompt || "",
          versions,
          currentVersionId: versions.length ? versions[versions.length - 1].id : null,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          seed: true,
        };
      });

      const merged = [...seedProjects, ...userProjects];
      localStorage.setItem(STORE.projects, JSON.stringify(merged));

      const active = localStorage.getItem(STORE.activeId);
      if (!merged.some((p) => p.id === active)) {
        localStorage.setItem(STORE.activeId, seedProjects[0].id);
      }

      localStorage.setItem(STORE.seedVersion, SEED_VERSION);
    } catch (e) {
      /* 种子数据异常时静默降级 */
    }
  }

  function init() {
    seedIfFirstRun();
    state.projects = loadProjects();
    state.activeId = localStorage.getItem(STORE.activeId) || null;

    const savedTheme = localStorage.getItem(STORE.theme) || "dark";
    applyTheme(savedTheme);

    renderExamples();
    renderProjects();
    updateModelBadge();

    const project = getActiveProject();
    if (project && project.versions.length) {
      $("topbar-title").textContent = project.name;
      renderChatForProject(project);
      renderVersions();
      renderVersion(getCurrentVersion(project));
      switchToWorkspace();
    } else {
      switchToHero();
    }

    bindEvents();
  }

  init();
})();
