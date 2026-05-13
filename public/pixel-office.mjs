const statusMap = {
  working: { label: 'Working', zh: '工作', color: '#38a8ff', state: '执行中' },
  idle: { label: 'Idle', zh: '待命', color: '#8b95a7', state: '待命中' },
  done: { label: 'Done', zh: '完成', color: '#28d17c', state: '同步完成' },
  stuck: { label: 'Alert', zh: '报警', color: '#ff4d5e', state: '异常排查' },
  timeout: { label: 'Timeout', zh: '超时', color: '#ff4d5e', state: '超时排查' },
  offline: { label: 'Offline', zh: '离线', color: '#51596d', state: '未连接' },
};
const deskNames = ['ATLAS','TELEGRAM','WECHAT','WHATSAPP','DISCORD','SLACK','FRONTEND','BACKEND','QA','ODOO','INBOX','SDR','REGISTRY','DEVOPS','DOCS'];
const shirts = ['#38a8ff','#9b7cff','#35d7ff','#ff4d5e','#28d17c','#ffb84d','#ef5da8','#f59e0b','#a78bfa','#22d3ee','#84cc16','#fb7185','#60a5fa','#eab308','#14b8a6'];
const hairs = ['#e5e7eb','#231f2e','#5b341e','#2c2230','#111827','#facc15','#f472b6','#92400e','#3b0764','#0f172a','#365314','#7f1d1d','#1e3a8a','#78350f','#134e4a'];
const desktopOffices = [
  {level:'vip',left:4,top:9,w:22,h:24},
  {level:'senior',left:31,top:9,w:16,h:18},{level:'senior',left:49,top:9,w:16,h:18},{level:'senior',left:67,top:9,w:16,h:18},
  {level:'standard',left:4,top:39,w:13,h:15},{level:'standard',left:19,top:39,w:13,h:15},{level:'standard',left:34,top:39,w:13,h:15},{level:'standard',left:49,top:39,w:13,h:15},
  {level:'standard',left:4,top:58,w:13,h:15},{level:'standard',left:19,top:58,w:13,h:15},{level:'standard',left:34,top:58,w:13,h:15},{level:'standard',left:49,top:58,w:13,h:15},
  {level:'standard',left:4,top:77,w:13,h:15},{level:'senior',left:19,top:76,w:16,h:17},{level:'standard',left:39,top:77,w:13,h:15},
];
const mobileOffices = [
  {level:'vip',left:4,top:8,w:30,h:13},
  {level:'senior',left:38,top:8,w:22,h:11},{level:'senior',left:64,top:8,w:22,h:11},{level:'senior',left:4,top:23,w:22,h:11},
  {level:'standard',left:30,top:23,w:21,h:9.5},{level:'standard',left:55,top:23,w:21,h:9.5},{level:'standard',left:4,top:36,w:21,h:9.5},{level:'standard',left:29,top:36,w:21,h:9.5},
  {level:'standard',left:54,top:36,w:21,h:9.5},{level:'standard',left:4,top:49,w:21,h:9.5},{level:'standard',left:29,top:49,w:21,h:9.5},{level:'standard',left:54,top:49,w:21,h:9.5},
  {level:'standard',left:4,top:62,w:21,h:9.5},{level:'senior',left:29,top:61,w:22,h:11},{level:'standard',left:55,top:62,w:21,h:9.5},
];
const amenityPoints = {
  tea: [[78,43],[84,47],[73,51]],
  mobileTea: [[77,87],[84,88],[72,90]],
  lounge: [[75,67],[84,71],[78,79]],
  mobileLounge: [[54,88],[62,89],[49,90]],
  server: [[72,83],[64,84]],
  corridor: [[58,35],[60,52],[58,70]],
  exit: [[85,89]],
};
let lastSnapshot = null;
let startedAt = performance.now();
let motionFrame = 0;
let actorMotion = new Map();
let mobileFilter = 'all';
const LAN_HOST = '192.168.10.30';
const API_CANDIDATES = (() => {
  const explicit = new URLSearchParams(window.location.search).get('api');
  if (explicit) return [explicit.replace(/\/$/, '')];
  const { protocol, hostname, port } = window.location;
  const candidates = [''];
  const isLocalName = !hostname || hostname === '0.0.0.0' || hostname === 'localhost' || hostname === '127.0.0.1';
  if (!isLocalName) candidates.push(`${protocol}//${hostname}:${port || '8788'}`);
  candidates.push(`http://${LAN_HOST}:8788`);
  return [...new Set(candidates)];
})();
let activeApiBase = API_CANDIDATES[0] || '';
const $ = (id) => document.getElementById(id);
const isMobile = () => window.matchMedia('(max-width: 900px)').matches;
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function fmt(ts){ if(!ts) return '暂无'; const d=new Date(ts); return Number.isFinite(d.getTime())?d.toLocaleTimeString():'暂无'; }
function compactText(s, n=92){ const t=String(s??'').replace(/\s+/g,' ').trim(); return t.length>n ? `${t.slice(0,n-1)}…` : t; }
function offices(){return isMobile()?mobileOffices:desktopOffices;}
function officeFor(i){return offices()[i]||desktopOffices[i]||desktopOffices[0];}
function homePoint(i){const o=officeFor(i); return {left:o.left+o.w*0.58, top:o.top+o.h*0.54};}
function doorPoint(i){const o=officeFor(i); return {left:o.left+o.w-2.2, top:o.top+o.h-4.2};}
function levelForAgent(a,i){ if(i===0) return 'vip'; if(i<=3 || i===13) return 'senior'; return 'standard'; }
function levelLabel(level){return level==='vip'?'L3 主脑间':level==='senior'?'L2 管理间':'L1 标准间';}
function officeState(a){
  const st=a.status||'idle';
  if(st==='working') return {text:'工作中', color:'#38a8ff'};
  if(st==='stuck'||st==='timeout') return {text:'异常处理中', color:'#ff4d5e'};
  if(st==='offline') return {text:'离线', color:'#51596d'};
  if(st==='done') return {text:'已完成 / 休息中', color:'#28d17c'};
  return {text:'休息中 / 无任务', color:'#8b95a7'};
}
function roleLabel(a,i){
  const role=String(a.role||'').trim();
  if(i===0) return '主控 / 编排 / 记忆';
  if(role.includes('Telegram')) return 'Telegram 通道';
  if(role.includes('微信')) return '微信通道';
  if(role.includes('WhatsApp') && !role.includes('Inbox')) return 'WhatsApp 通道';
  if(role.includes('Discord')) return 'Discord 通道';
  if(role.includes('Slack')) return 'Slack 通道';
  if(role.includes('前端')) return 'A岗 前端/UI';
  if(role.includes('后端')) return 'B岗 后端/API/权限';
  if(role.includes('QA')) return 'C岗 QA/回归';
  if(role.includes('Odoo')) return 'D岗 Odoo Adapter';
  if(role.includes('Inbox')) return 'E岗 WhatsApp/Inbox';
  if(role.includes('AI获客')) return 'F岗 AI获客/背调';
  if(role.includes('插件')) return 'G岗 插件中心';
  if(role.includes('DevOps')) return 'H岗 DevOps/健康';
  if(role.includes('文档')) return 'I岗 文档/交付';
  return role || 'Agent 岗位';
}
function deskLabel(a, i){
  const raw=(a.displayName||a.agentId||deskNames[i]||`AGENT${i+1}`).replace(/^Ctomall\d+\s*/i,'').replace(/bot$/i,'');
  return (deskNames[i]||raw).toUpperCase().slice(0,10);
}
async function fetchSnapshotFrom(base){
  const res=await fetch(`${base}/api/snapshot?t=${Date.now()}`,{cache:'no-store',mode:'cors',headers:{'Cache-Control':'no-cache, no-store, must-revalidate','Pragma':'no-cache'}});
  if(!res.ok) throw new Error(`${base || 'same-origin'} HTTP ${res.status}`);
  return await res.json();
}
async function loadSnapshot(){
  const candidates = [activeApiBase, ...API_CANDIDATES].filter((v,i,a)=>a.indexOf(v)===i);
  const errors=[];
  for (const base of candidates){
    try{ lastSnapshot=await fetchSnapshotFrom(base); activeApiBase=base; render(lastSnapshot); return; }
    catch(e){ errors.push(`${base || 'same-origin'}: ${e.message}`); }
  }
  const msg='[读取失败] '+(errors[0]||'Failed to fetch')+' · 已尝试同源与 LAN 8788';
  if ($('bottom-status')) $('bottom-status').textContent=msg;
  if ($('mobile-cycle')) $('mobile-cycle').innerHTML=`<p class="empty">${esc(msg)}</p>`;
  console.error('snapshot load failed', errors);
}
function render(data){
  const agents=data.agents||[];
  const summary=data.summary||{};
  const channels=data.channelSummary?.channels||[];
  const active=agents.find(a=>a.status==='working')||agents.find(a=>a.status==='stuck'||a.status==='timeout')||agents[0];
  $('subtitle').textContent=`Private offices by level + movement rules · Hermes ${data.channelSummary?.hermes||0} + OpenClaw ${data.channelSummary?.openclaw||0} · ${channels.length} Channels · tea room + lounge · 8788`;
  $('m-total').textContent=summary.total??agents.length;
  $('m-working').textContent=summary.working??0;
  $('m-idle').textContent=summary.idle??0;
  $('m-stuck').textContent=summary.stuck??0;
  $('m-channels').textContent=channels.length;
  const activeText=active?`[${statusMap[active.status]?.state||active.status}] ${active.displayName} · ${compactText(active.currentTask || active.currentStep || '在线', isMobile()?38:86)}`:'[待命] 等待 Agent 加入总部';
  $('bottom-status').textContent=activeText;
  renderMobileSummary(data, agents, active);
  const floor=$('floor'); if(floor) floor.classList.toggle('compact-mobile', isMobile());
  renderOffices(agents);
  renderAgents(agents);
  renderHud(agents);
  renderDesktopPanels(data, agents);
  renderMobileCommand(data, agents, active);
}
function renderOffices(agents){
  const layer=$('office-layer'); if(!layer) return;
  layer.innerHTML=agents.slice(0,15).map((a,i)=>{
    const o=officeFor(i); const level=levelForAgent(a,i); const name=deskLabel(a,i);
    return `<section class="office ${esc(level)} level-${esc(level)}" data-office="${i}" style="left:${o.left}%;top:${o.top}%;width:${o.w}%;height:${o.h}%" title="${esc(a.displayName)} · ${esc(roleLabel(a,i))} · ${esc(levelLabel(level))} · ${esc(officeState(a).text)}">
      <span class="office-title">${esc(name)}</span><span class="office-role">${esc(roleLabel(a,i))}</span><span class="office-level">${esc(levelLabel(level))}</span><span class="office-state" style="--state-color:${officeState(a).color}"><i></i>${esc(officeState(a).text)}</span><i class="office-desk"></i><i class="office-screen"></i><i class="office-chair"></i><i class="door"></i>
    </section>`;
  }).join('');
}
function renderAgents(agents){
  const layer=$('agent-layer'); if(!layer) return;
  layer.innerHTML=agents.slice(0,15).map((a,i)=>{
    const st=statusMap[a.status]||statusMap.idle; const home=homePoint(i);
    return `<div class="agent ${esc(a.status||'idle')}" data-idx="${i}" data-status="${esc(a.status||'idle')}" title="${esc(a.displayName)} · ${esc(a.role||'Agent')} · ${esc(st.label)}" style="left:${home.left}%;top:${home.top}%;--shirt:${shirts[i%shirts.length]};--hair:${hairs[i%hairs.length]};--dot:${st.color}">
      <span class="name">${esc(deskLabel(a,i))}</span><i class="dot"></i><div class="bot"><i class="hair"></i><i class="head"></i><i class="neck"></i><i class="body"></i><i class="arm l"></i><i class="arm r"></i><i class="leg l"></i><i class="leg r"></i><i class="shoe l"></i><i class="shoe r"></i></div>
    </div>`;
  }).join('');
}
function movementRule(status,i,t){
  if(status==='working') return {mode:'desk-focus', reason:'执行任务，只在本办公室内活动', canMove:true};
  if(status==='stuck'||status==='timeout') return {mode:'server-alert', reason:'异常/超时，前往服务器报警区', canMove:true};
  if(status==='offline') return {mode:'exit', reason:'离线，停在出口区', canMove:true};
  const shift=Math.floor((t/18 + i*0.37)) % 6;
  if(shift===0) return {mode:'tea', reason:'空闲补给，去茶水区', canMove:true};
  if(shift===3 && i%3===0) return {mode:'lounge', reason:'轮值休息，去休息区', canMove:true};
  if(shift===4 && i%5===0) return {mode:'corridor', reason:'低频巡检，走廊查看', canMove:true};
  return {mode:'home', reason:'无任务，留在办公室', canMove:false};
}
function targetForAgent(status,i,t){
  const home=homePoint(i); const door=doorPoint(i); const rule=movementRule(status,i,t);
  if(rule.mode==='desk-focus') return {left:home.left+Math.sin(t*1.7+i)*0.55, top:home.top+Math.cos(t*1.2+i)*0.35, walking:true, office:i, reason:rule.reason, mode:rule.mode};
  if(rule.mode==='server-alert'){
    const p=amenityPoints.server[(Math.floor(t*.45+i)%amenityPoints.server.length)];
    return {left:p[0]+(i%2)*1.2, top:p[1], walking:true, office:null, reason:rule.reason, mode:rule.mode};
  }
  if(rule.mode==='exit'){
    const p=amenityPoints.exit[0]; return {left:p[0], top:p[1], walking:false, office:null, reason:rule.reason, mode:rule.mode};
  }
  if(rule.mode==='home') return {left:home.left, top:home.top, walking:false, office:i, reason:rule.reason, mode:rule.mode};
  const phase=(t*0.18+i*0.11)%1;
  if(phase<0.2) return {left:door.left, top:door.top, walking:true, office:i, reason:rule.reason, mode:rule.mode};
  if(rule.mode==='tea'){
    const points=isMobile()?amenityPoints.mobileTea:amenityPoints.tea;
    const p=points[(i+Math.floor(t*.22))%points.length]; return {left:p[0], top:p[1], walking:true, office:null, reason:rule.reason, mode:rule.mode};
  }
  if(rule.mode==='lounge'){
    const points=isMobile()?amenityPoints.mobileLounge:amenityPoints.lounge;
    const p=points[(i+Math.floor(t*.2))%points.length]; return {left:p[0], top:p[1], walking:true, office:null, reason:rule.reason, mode:rule.mode};
  }
  const p=amenityPoints.corridor[(i+Math.floor(t*.2))%amenityPoints.corridor.length];
  return {left:p[0], top:p[1], walking:true, office:null, reason:rule.reason, mode:rule.mode};
}
function startMotionLoop(){
  if(motionFrame) cancelAnimationFrame(motionFrame);
  const loop=()=>{
    const t=(performance.now()-startedAt)/1000;
    const open=new Set();
    document.querySelectorAll('.agent').forEach((el)=>{
      const i=Number(el.dataset.idx||0); const st=el.dataset.status||'idle'; const pos=targetForAgent(st,i,t); const prev=actorMotion.get(i);
      el.style.left=pos.left.toFixed(2)+'%'; el.style.top=pos.top.toFixed(2)+'%';
      el.classList.toggle('walking', !!pos.walking); el.dataset.motionMode=pos.mode||'home'; el.dataset.motionReason=pos.reason||''; el.title=[el.title.split(' · 移动:')[0], '移动:'+ (pos.reason||'')].join(' · '); if(pos.office!==null) open.add(pos.office);
      if(prev && Math.hypot(prev.left-pos.left, prev.top-pos.top)>1.6 && Math.random()<0.13) addTrail(pos.left,pos.top);
      actorMotion.set(i,pos);
    });
    document.querySelectorAll('.office').forEach((el)=>el.classList.toggle('open', open.has(Number(el.dataset.office))));
    const moving=[...document.querySelectorAll('.agent.walking')].length; const rn=$('rule-note'); if(rn) rn.textContent=`秒级实时 · ${new Date().toLocaleTimeString()} · 移动规则：工作/异常优先；空闲按班次去茶水区/休息区；当前移动 ${moving}/15`;
    motionFrame=requestAnimationFrame(loop);
  };
  motionFrame=requestAnimationFrame(loop);
}
function addTrail(left, top){ const floor=$('floor'); if(!floor) return; const d=document.createElement('i'); d.className='trail'; d.style.left=left+'%'; d.style.top=top+'%'; floor.appendChild(d); setTimeout(()=>d.remove(),1200); }
function renderHud(agents){
  const hud=$('status-hud'); if(!hud) return;
  hud.innerHTML=agents.slice(0,15).map((a,i)=>{ const st=statusMap[a.status]||statusMap.idle; return `<span class="status-pill" style="--pill:${st.color}" title="${esc(a.displayName)}"><i></i>${esc(deskLabel(a,i))} ${esc(st.label)}</span>`; }).join('');
}
function renderDesktopPanels(data, agents){
  if (!$('diary-content')) return;
  const events=(data.events||[]).slice(0,7);
  $('diary-content').innerHTML=events.length?events.map(e=>`<p><b>${esc(fmt(e.ts))}</b> ${esc(e.displayName||'System')}：${esc(compactText(e.text||'', 138))}</p>`).join(''):'<p class="empty">暂无最近日志</p>';
  const counts=agents.reduce((m,a)=>{m[a.source||'Agent']=(m[a.source||'Agent']||0)+1; return m;},{});
  $('state-grid').innerHTML=`<button>Idle ${data.summary?.idle??0}</button><button>Working ${data.summary?.working??0}</button><button>Channels ${data.channelSummary?.channels?.length??0}</button><button>Alert ${data.summary?.stuck??0}</button><button>Hermes ${counts.Hermes||0}</button><button>OpenClaw ${counts.OpenClaw||0}</button>`;
  $('task-flow').innerHTML=(data.taskFlow||[]).slice(0,8).map(e=>`<li><b>${esc(e.displayName)}</b><span>${esc(compactText(e.text, 118))}</span></li>`).join('')||'<li><span>暂无任务流</span></li>';
}

function statusClass(status){
  if(status==='stuck'||status==='timeout') return 'warn';
  if(status==='working') return 'ok';
  if(status==='offline') return 'offline';
  return '';
}
function renderMobileSummary(data, agents, active){
  if(!$('mobile-summary')) return;
  const s=data.summary||{};
  const alertCount=(s.stuck??0)+(s.timeout??0);
  const headline=alertCount>0?`有 ${alertCount} 个报警需关注`:(s.working??0)>0?`${s.working} 个 Agent 执行中`:'全部空闲待命';
  $('mobile-headline').textContent=headline;
  $('mobile-updated').textContent=`更新 ${fmt(data.generatedAt)}`;
  $('mobile-summary-chips').innerHTML=`<div class="summary-chip"><span>工作</span><b>${esc(s.working??0)}</b></div><div class="summary-chip"><span>空闲</span><b>${esc(s.idle??0)}</b></div><div class="summary-chip warn"><span>报警</span><b>${esc(alertCount)}</b></div><div class="summary-chip"><span>通道</span><b>${esc(data.channelSummary?.channels?.length??0)}</b></div>`;
}
function setMobileFilter(next){ mobileFilter=next; if(lastSnapshot) renderMobileCommand(lastSnapshot, lastSnapshot.agents||[], (lastSnapshot.agents||[]).find(a=>a.status==='working')||(lastSnapshot.agents||[]).find(a=>a.status==='stuck'||a.status==='timeout')||(lastSnapshot.agents||[])[0]); }

function pill(status){ const st=statusMap[status]||statusMap.idle; const cls=(status==='stuck'||status==='timeout')?'warn':(status==='working'?'ok':''); return `<span class="status-pill-mini ${cls}">${esc(st.zh)}</span>`; }
function renderMobileCommand(data, agents, active){
  if (!$('mobile-command')) return;
  const cycle=data.cycle||{}; const cycleStatus=cycle.status||'unknown';
  $('mobile-cycle').innerHTML=`<div class="cycle-title">${esc(cycle.name||'暂无周期')}</div><div class="cycle-meta">状态：${pill(cycleStatus.includes('completed')?'done':cycleStatus.includes('stuck')?'stuck':'working')} · 更新：${esc(fmt(cycle.updated_at||data.generatedAt))}</div><div class="cycle-meta">下一步：${esc(compactText(cycle.next_step||'等待主控派发下一步', 108))}</div>`;
  const activeColor=(statusMap[active?.status]||statusMap.idle).color;
  $('mobile-active').innerHTML=active?`<div class="mobile-row compact ${statusClass(active.status)}" style="--row-color:${activeColor}"><div><strong>${esc(active.displayName)}</strong><small>${esc(compactText(active.currentStep||active.currentTask||'在线', 82))}</small></div><em>${esc((statusMap[active.status]||statusMap.idle).zh)}</em></div>`:'<p class="empty">暂无主控状态</p>';
  const blockers=(data.blockers||[]).slice(0,3);
  $('mobile-blockers').innerHTML=blockers.length?blockers.map(b=>`<div class="mobile-row compact warn" style="--row-color:#ff4d5e"><div><strong>${esc(b.displayName||b.agentId||'System')}</strong><small>${esc(compactText(b.text||'', 86))}</small></div><em>${esc(fmt(b.ts))}</em></div>`).join(''):'<div class="mobile-row compact" style="--row-color:#28d17c"><div><strong>暂无阻塞</strong><small>当前没有新的报警阻塞</small></div><em>OK</em></div>';
  const filters=[['all','全部'],['working','工作'],['idle','空闲'],['alert','报警']];
  if($('mobile-filters')) $('mobile-filters').innerHTML=filters.map(([k,label])=>`<button class="mobile-filter ${mobileFilter===k?'active':''}" data-filter="${k}">${label}</button>`).join('');
  document.querySelectorAll('.mobile-filter').forEach(btn=>btn.onclick=()=>setMobileFilter(btn.dataset.filter||'all'));
  const visibleAgents=agents.map((a,i)=>({a,i})).filter(({a})=> mobileFilter==='all' || (mobileFilter==='alert'?(a.status==='stuck'||a.status==='timeout'):a.status===mobileFilter));
  $('mobile-agents').innerHTML=visibleAgents.map(({a,i})=>{ const st=statusMap[a.status]||statusMap.idle; return `<div class="mobile-row compact ${statusClass(a.status)}" style="--row-color:${st.color}"><div><strong>${esc(deskLabel(a,i))} · ${esc(a.displayName)}</strong><small>${esc(levelLabel(levelForAgent(a,i)))} · ${esc(roleLabel(a,i))}</small></div><em>${esc(st.zh)}</em></div>`; }).join('') || '<div class="mobile-row compact"><div><strong>无匹配 Agent</strong><small>切换筛选查看其他状态</small></div><em>-</em></div>';
  const flow=(data.taskFlow||[]).slice(0,5);
  $('mobile-flow').innerHTML=flow.length?flow.map(e=>`<div class="mobile-row compact" style="--row-color:#35d7ff"><div><strong>${esc(e.displayName||'System')}</strong><small>${esc(compactText(e.text||'', 86))}</small></div><em>${esc(fmt(e.ts))}</em></div>`).join(''):'<div class="mobile-row compact"><div><strong>暂无任务流</strong><small>等待下一轮派发</small></div><em>-</em></div>';
}
function tick(){ const t=(performance.now()-startedAt)/1000; document.documentElement.style.setProperty('--tick', String(t)); requestAnimationFrame(tick); }
loadSnapshot();
setInterval(loadSnapshot,1000);
window.addEventListener('resize', () => { if (lastSnapshot) render(lastSnapshot); });
requestAnimationFrame(tick);
startMotionLoop();
