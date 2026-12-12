/* ============================================================
 * 预置示例项目（首次打开时注入 localStorage）
 * 让评测者无需配置 API Key 即可体验完整效果。
 * 记账本含 2 个版本，用于演示「版本回滚」与「版本对比」。
 * 所有示例应用均通过 CSS 变量 + data-theme 跟随外层深浅色主题。
 * ============================================================ */

var __THEME_VARS = ':root{--bg:#0f1216;--text:#e8eaed;--card:#161a20;--border:#23272e;--input:#0f1216;--accent:#0fdc78;--accent-ink:#04130a;--muted:#6b7480;--danger:#f87454}:root[data-theme="light"]{--bg:#f5f6f8;--text:#1a1c1e;--card:#fff;--border:#e2e4e8;--input:#fff;--accent:#0ab861;--accent-ink:#fff;--muted:#8a929c;--danger:#f87454}';

window.SEED_PROJECTS = [
  {
    name: "示例 · 记账本",
    prompt: "带分类和图表的个人记账本",
    versions: [
      {
        instruction: "基础记账本",
        summary: "支持添加/删除支出，本地持久化",
        code: `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>记账本</title>
<style>
${__THEME_VARS}
*{box-sizing:border-box;margin:0}
body{font-family:system-ui,-apple-system,"PingFang SC",sans-serif;background:var(--bg);color:var(--text);padding:24px;max-width:640px;margin:0 auto}
h1{font-size:22px;margin-bottom:16px}
.card{background:var(--card);border-radius:14px;padding:20px;box-shadow:0 2px 10px rgba(0,0,0,.05);margin-bottom:16px}
.total{font-size:32px;font-weight:700;color:var(--accent)}
form{display:flex;gap:8px;flex-wrap:wrap}
input,select,button{padding:10px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;background:var(--input);color:var(--text)}
button{background:var(--accent);color:var(--accent-ink);border:none;cursor:pointer;font-weight:600}
ul{list-style:none;padding:0}
li{display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--border);align-items:center}
.meta{color:var(--muted);font-size:13px}
.del{background:none;border:none;color:var(--danger);cursor:pointer;font-size:14px}
</style>
</head>
<body>
<h1>💰 记账本</h1>
<div class="card"><div style="color:var(--muted);font-size:13px">本月支出</div><div class="total" id="total">¥0</div></div>
<div class="card">
  <form id="form">
    <input id="amount" type="number" placeholder="金额" required>
    <select id="cat"><option>餐饮</option><option>交通</option><option>购物</option><option>娱乐</option><option>其他</option></select>
    <input id="note" placeholder="说明（可选）">
    <button type="submit">添加</button>
  </form>
</div>
<ul id="list" class="card"></ul>
<script>
var KEY='expenses';
var items=JSON.parse(localStorage.getItem(KEY)||'[]');
function save(){localStorage.setItem(KEY,JSON.stringify(items))}
function render(){
  document.getElementById('total').textContent='¥'+items.reduce(function(s,i){return s+Number(i.amount)},0).toFixed(2);
  var ul=document.getElementById('list');ul.innerHTML='';
  items.slice().reverse().forEach(function(i){
    var li=document.createElement('li');
    li.innerHTML='<div><div>'+i.cat+' · '+i.note+'</div><div class="meta">'+i.time+'</div></div><div><b>¥'+Number(i.amount).toFixed(2)+'</b> <button class="del" data-k="'+i.time+'">✕</button></div>';
    ul.appendChild(li);
  });
  document.querySelectorAll('.del').forEach(function(b){b.onclick=function(){items=items.filter(function(i){return i.time!==b.dataset.k});save();render()}});
}
document.getElementById('form').onsubmit=function(e){
  e.preventDefault();
  var a=Number(document.getElementById('amount').value);if(!a)return;
  items.push({amount:a,cat:document.getElementById('cat').value,note:document.getElementById('note').value||'-',time:new Date().toLocaleString('zh-CN')});
  save();render();this.reset();
};
render();
</script>
</body>
</html>`,
      },
      {
        instruction: "增加分类统计图表",
        summary: "新增按分类汇总的统计条形图",
        code: `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>记账本</title>
<style>
${__THEME_VARS}
*{box-sizing:border-box;margin:0}
body{font-family:system-ui,-apple-system,"PingFang SC",sans-serif;background:var(--bg);color:var(--text);padding:24px;max-width:640px;margin:0 auto}
h1{font-size:22px;margin-bottom:16px}
.card{background:var(--card);border-radius:14px;padding:20px;box-shadow:0 2px 10px rgba(0,0,0,.05);margin-bottom:16px}
.total{font-size:32px;font-weight:700;color:var(--accent)}
form{display:flex;gap:8px;flex-wrap:wrap}
input,select,button{padding:10px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;background:var(--input);color:var(--text)}
button{background:var(--accent);color:var(--accent-ink);border:none;cursor:pointer;font-weight:600}
ul{list-style:none;padding:0}
li{display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--border);align-items:center}
.meta{color:var(--muted);font-size:13px}
.del{background:none;border:none;color:var(--danger);cursor:pointer;font-size:14px}
h2{font-size:16px;margin-bottom:12px}
.bar-row{margin-bottom:12px}
.bar-head{display:flex;justify-content:space-between;font-size:13px;margin-bottom:5px}
.bar{background:var(--border);border-radius:6px;height:8px;overflow:hidden}
.bar i{display:block;background:var(--accent);height:8px;border-radius:6px}
</style>
</head>
<body>
<h1>💰 记账本</h1>
<div class="card"><div style="color:var(--muted);font-size:13px">本月支出</div><div class="total" id="total">¥0</div></div>
<div class="card">
  <form id="form">
    <input id="amount" type="number" placeholder="金额" required>
    <select id="cat"><option>餐饮</option><option>交通</option><option>购物</option><option>娱乐</option><option>其他</option></select>
    <input id="note" placeholder="说明（可选）">
    <button type="submit">添加</button>
  </form>
</div>
<div class="card"><h2>📊 分类统计</h2><div id="bars"></div></div>
<ul id="list" class="card"></ul>
<script>
var KEY='expenses';
var items=JSON.parse(localStorage.getItem(KEY)||'[]');
function save(){localStorage.setItem(KEY,JSON.stringify(items))}
function render(){
  document.getElementById('total').textContent='¥'+items.reduce(function(s,i){return s+Number(i.amount)},0).toFixed(2);
  var map={};
  items.forEach(function(i){map[i.cat]=(map[i.cat]||0)+Number(i.amount)});
  var cats=Object.keys(map);var bars=document.getElementById('bars');
  if(!cats.length){bars.innerHTML='<div class="meta">暂无数据，先添加一笔支出吧</div>'}
  else{
    var max=Math.max.apply(null,cats.map(function(c){return map[c]}));
    bars.innerHTML=cats.map(function(c){
      var pct=Math.round(map[c]/max*100);
      return '<div class="bar-row"><div class="bar-head"><span>'+c+'</span><span>¥'+map[c].toFixed(2)+'</span></div><div class="bar"><i style="width:'+pct+'%"></i></div></div>';
    }).join('');
  }
  var ul=document.getElementById('list');ul.innerHTML='';
  items.slice().reverse().forEach(function(i){
    var li=document.createElement('li');
    li.innerHTML='<div><div>'+i.cat+' · '+i.note+'</div><div class="meta">'+i.time+'</div></div><div><b>¥'+Number(i.amount).toFixed(2)+'</b> <button class="del" data-k="'+i.time+'">✕</button></div>';
    ul.appendChild(li);
  });
  document.querySelectorAll('.del').forEach(function(b){b.onclick=function(){items=items.filter(function(i){return i.time!==b.dataset.k});save();render()}});
}
document.getElementById('form').onsubmit=function(e){
  e.preventDefault();
  var a=Number(document.getElementById('amount').value);if(!a)return;
  items.push({amount:a,cat:document.getElementById('cat').value,note:document.getElementById('note').value||'-',time:new Date().toLocaleString('zh-CN')});
  save();render();this.reset();
};
render();
</script>
</body>
</html>`,
      },
    ],
  },
  {
    name: "示例 · 番茄钟",
    prompt: "番茄钟 + 待办清单",
    versions: [
      {
        instruction: "番茄钟 + 待办清单",
        summary: "25 分钟专注计时 + 待办持久化",
        code: `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>番茄钟</title>
<style>
${__THEME_VARS}
*{box-sizing:border-box;margin:0}
body{font-family:system-ui,-apple-system,"PingFang SC",sans-serif;background:var(--bg);color:var(--text);padding:24px;max-width:560px;margin:0 auto}
h1{font-size:22px;margin-bottom:16px}
.timer{font-size:72px;font-weight:700;text-align:center;color:var(--accent);margin:24px 0;font-variant-numeric:tabular-nums}
.btns{display:flex;gap:10px;justify-content:center;margin-bottom:24px}
button{padding:10px 18px;border-radius:10px;border:none;cursor:pointer;font-size:14px;font-weight:600}
#start{background:var(--accent);color:var(--accent-ink)}
#reset{background:var(--border);color:var(--text)}
.card{background:var(--card);border-radius:14px;padding:20px}
h2{font-size:16px;margin-bottom:12px}
form{display:flex;gap:8px;margin-bottom:12px}
input{flex:1;padding:10px 12px;border:1px solid var(--border);border-radius:8px;background:var(--input);color:var(--text);font-size:14px}
ul{list-style:none;padding:0}
li{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)}
li.done span{text-decoration:line-through;color:var(--muted)}
li button{background:none;border:none;color:var(--danger);cursor:pointer;font-size:14px}
.empty{color:var(--muted);font-size:13px}
</style>
</head>
<body>
<h1>🍅 番茄钟</h1>
<div class="timer" id="timer">25:00</div>
<div class="btns"><button id="start">开始</button><button id="reset">重置</button></div>
<div class="card">
  <h2>📝 待办清单</h2>
  <form id="tf"><input id="ti" placeholder="添加一个任务，回车确认"><button type="submit" style="background:var(--accent);color:var(--accent-ink)">添加</button></form>
  <ul id="tl"></ul>
</div>
<script>
var KEY='todos';var todos=JSON.parse(localStorage.getItem(KEY)||'[]');
var TOTAL=25*60,left=TOTAL,run=false,iv=null;
function fmt(s){var m=Math.floor(s/60),r=s%60;return (m<10?'0':'')+m+':'+(r<10?'0':'')+r}
function draw(){document.getElementById('timer').textContent=fmt(left)}
function render(){
  var ul=document.getElementById('tl');ul.innerHTML='';
  if(!todos.length){ul.innerHTML='<div class="empty">暂无任务</div>';return}
  todos.forEach(function(t,i){
    var li=document.createElement('li');if(t.done)li.className='done';
    li.innerHTML='<span>'+t.text+'</span><div><button data-i="'+i+'" data-a="t">✓</button> <button data-i="'+i+'" data-a="d">✕</button></div>';
    ul.appendChild(li);
  });
  ul.querySelectorAll('button').forEach(function(b){b.onclick=function(){
    var i=Number(b.dataset.i);
    if(b.dataset.a==='t')todos[i].done=!todos[i].done;else todos.splice(i,1);
    localStorage.setItem(KEY,JSON.stringify(todos));render();
  }});
}
document.getElementById('tf').onsubmit=function(e){e.preventDefault();var v=document.getElementById('ti').value.trim();if(v){todos.push({text:v,done:false});localStorage.setItem(KEY,JSON.stringify(todos));this.reset();render()}};
document.getElementById('start').onclick=function(){
  if(run){run=false;clearInterval(iv);this.textContent='继续';return}
  run=true;this.textContent='暂停';
  iv=setInterval(function(){left--;draw();if(left<=0){clearInterval(iv);run=false;document.getElementById('start').textContent='开始';left=TOTAL;}},1000);
};
document.getElementById('reset').onclick=function(){clearInterval(iv);run=false;left=TOTAL;draw();document.getElementById('start').textContent='开始'};
draw();render();
</script>
</body>
</html>`,
      },
    ],
  },
  {
    name: "示例 · 贪吃蛇",
    prompt: "可玩的贪吃蛇小游戏",
    versions: [
      {
        instruction: "贪吃蛇小游戏",
        summary: "方向键控制，最高分本地保存",
        code: `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>贪吃蛇</title>
<style>
${__THEME_VARS}
*{box-sizing:border-box;margin:0}
body{font-family:system-ui,-apple-system,"PingFang SC",sans-serif;background:var(--bg);color:var(--text);padding:24px;max-width:480px;margin:0 auto;text-align:center}
h1{font-size:22px;margin-bottom:8px}
.score{font-size:14px;color:var(--muted);margin-bottom:16px}
.wrap{display:inline-block;border:1px solid var(--border);border-radius:12px;overflow:hidden;line-height:0}
canvas{display:block}
.hint{color:var(--muted);font-size:12px;margin-top:14px}
</style>
</head>
<body>
<h1>🐍 贪吃蛇</h1>
<div class="score">得分：<span id="s">0</span> · 最高：<span id="h">0</span></div>
<div class="wrap"><canvas id="c" width="400" height="400"></canvas></div>
<p class="hint">方向键 / WASD 控制 · 空格暂停 · R 重开</p>
<script>
var c=document.getElementById('c'),ctx=c.getContext('2d');
var N=20,cell=20,snake,dir,nextDir,food,score,best,alive,timer;
best=Number(localStorage.getItem('snake_best')||0);
function reset(){
  snake=[{x:10,y:10},{x:9,y:10},{x:8,y:10}];
  dir={x:1,y:0};nextDir=dir;score=0;alive=true;placeFood();
  document.getElementById('s').textContent=score;document.getElementById('h').textContent=best;
}
function placeFood(){do{food={x:Math.floor(Math.random()*N),y:Math.floor(Math.random()*N)}}while(snake.some(function(p){return p.x===food.x&&p.y===food.y}))}
function step(){
  if(!alive)return;dir=nextDir;
  var h={x:snake[0].x+dir.x,y:snake[0].y+dir.y};
  if(h.x<0||h.x>=N||h.y<0||h.y>=N||snake.some(function(p){return p.x===h.x&&p.y===h.y})){
    alive=false;
    if(score>best){best=score;localStorage.setItem('snake_best',String(best));document.getElementById('h').textContent=best}
    return;
  }
  snake.unshift(h);
  if(h.x===food.x&&h.y===food.y){score++;document.getElementById('s').textContent=score;placeFood()}
  else snake.pop();
}
function draw(){
  var dark=document.documentElement.getAttribute('data-theme')!=='light';
  ctx.fillStyle=dark?'#101418':'#eef1f5';ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle=dark?'#0fdc78':'#0ab861';ctx.fillRect(food.x*cell,food.y*cell,cell-2,cell-2);
  snake.forEach(function(p,i){ctx.fillStyle=i===0?(dark?'#32f08c':'#0ab861'):(dark?'#0ab861':'#19c37d');ctx.fillRect(p.x*cell,p.y*cell,cell-2,cell-2)});
  if(!alive){ctx.fillStyle='rgba(0,0,0,.65)';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#fff';ctx.font='20px sans-serif';ctx.textAlign='center';ctx.fillText('游戏结束 · 按 R 重开',c.width/2,c.height/2)}
}
function loop(){step();draw()}
document.addEventListener('keydown',function(e){
  var k=e.key.toLowerCase();
  if(k===' '){e.preventDefault();alive=!alive;return}
  if(k==='r'){reset();draw();return}
  var m={arrowup:{x:0,y:-1},w:{x:0,y:-1},arrowdown:{x:0,y:1},s:{x:0,y:1},arrowleft:{x:-1,y:0},a:{x:-1,y:0},arrowright:{x:1,y:0},d:{x:1,y:0}};
  var nd=m[k];if(nd&&!(nd.x===-dir.x&&nd.y===-dir.y))nextDir=nd;
});
reset();draw();timer=setInterval(loop,120);
</script>
</body>
</html>`,
      },
    ],
  },
];
