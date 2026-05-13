import * as THREE from '/vendor/three.module.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x050816, 24, 62);

const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 120);
camera.position.set(13, 13, 18);
camera.lookAt(0, 0, 0);

const office = new THREE.Group();
scene.add(office);

const agentsById = new Map();
const walkers = [];
let snapshot = null;
let lastFetch = 0;
let hovered = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(-10, -10);

const statusColor = {
  working: 0x4ea1ff,
  idle: 0x52627f,
  done: 0x3df2a3,
  stuck: 0xff5573,
  timeout: 0xff5573,
  offline: 0x24293a,
};
const statusLabel = { working: '工作中', idle: '空闲', done: '已完成', stuck: '卡住', timeout: '超时', offline: '离线' };

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: opts.roughness ?? .48, metalness: opts.metalness ?? .08, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 0, transparent: opts.transparent ?? false, opacity: opts.opacity ?? 1 });
}

const floorMat = new THREE.MeshStandardMaterial({ color: 0x10182f, roughness: .78, metalness: .05 });
const floor = new THREE.Mesh(new THREE.BoxGeometry(28, .28, 18), floorMat);
floor.position.y = -0.16;
floor.receiveShadow = true;
office.add(floor);

const grid = new THREE.GridHelper(28, 28, 0x314164, 0x1b2540);
grid.position.y = .01;
office.add(grid);

const wallMat = mat(0x0b1022, { roughness: .7 });
const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 5, .3), wallMat);
backWall.position.set(0, 2.35, -9.1);
backWall.receiveShadow = true;
office.add(backWall);
const leftWall = new THREE.Mesh(new THREE.BoxGeometry(.3, 5, 18), wallMat);
leftWall.position.set(-14.1, 2.35, 0);
leftWall.receiveShadow = true;
office.add(leftWall);

const hemi = new THREE.HemisphereLight(0xbfd7ff, 0x050816, 1.9);
scene.add(hemi);
const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(8, 14, 8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
scene.add(keyLight);
const blueLight = new THREE.PointLight(0x4ea1ff, 18, 30);
blueLight.position.set(-8, 5, 3);
scene.add(blueLight);

function makeTextSprite(text, opts = {}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const scale = 2;
  canvas.width = (opts.width || 420) * scale;
  canvas.height = (opts.height || 90) * scale;
  ctx.scale(scale, scale);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.font = `${opts.weight || 800} ${opts.size || 28}px Inter, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (opts.bg) {
    ctx.fillStyle = opts.bg;
    roundRect(ctx, 0, 0, canvas.width/scale, canvas.height/scale, 18);
    ctx.fill();
  }
  ctx.fillStyle = opts.color || '#eaf1ff';
  wrapText(ctx, text, canvas.width/(2*scale), canvas.height/(2*scale), (opts.width || 420) - 32, opts.lineHeight || 32);
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set((opts.width || 420) / 90, (opts.height || 90) / 90, 1);
  return sprite;
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const s = String(text || '');
  if (ctx.measureText(s).width <= maxWidth) { ctx.fillText(s, x, y); return; }
  const chars = [...s]; let line = ''; const lines=[];
  for (const c of chars) { const t=line+c; if (ctx.measureText(t).width > maxWidth && line) { lines.push(line); line=c; } else line=t; }
  if (line) lines.push(line);
  const top = y - (Math.min(lines.length,2)-1)*lineHeight/2;
  lines.slice(0,2).forEach((l,i)=>ctx.fillText(l, x, top+i*lineHeight));
}

function createDesk(agent, pos) {
  const group = new THREE.Group();
  group.userData.agentId = agent.agentId;
  group.position.set(pos.x, 0, pos.z);

  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.2, .28, 1.38), mat(0x27304a, { roughness: .6 }));
  desk.position.y = .72;
  desk.castShadow = true; desk.receiveShadow = true;
  group.add(desk);

  const legs = [ [-.86,.35,-.48], [.86,.35,-.48], [-.86,.35,.48], [.86,.35,.48] ];
  legs.forEach(([x,y,z]) => { const l = new THREE.Mesh(new THREE.BoxGeometry(.12,.72,.12), mat(0x12192b)); l.position.set(x,y,z); l.castShadow=true; group.add(l); });

  const screen = new THREE.Mesh(new THREE.BoxGeometry(1.16, .72, .08), mat(0x06101f, { emissive: 0x4ea1ff, emissiveIntensity: .2 }));
  screen.position.set(0, 1.22, -.38);
  screen.castShadow = true;
  group.add(screen);
  const screenGlow = new THREE.PointLight(0x4ea1ff, 1.5, 4);
  screenGlow.position.set(0, 1.25, -.18);
  group.add(screenGlow);

  const keyboard = new THREE.Mesh(new THREE.BoxGeometry(.92, .045, .34), mat(0x070b13));
  keyboard.position.set(0, .9, .16);
  group.add(keyboard);

  const chair = new THREE.Group();
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(.72, .12, .68), mat(0x11131a, { roughness: .55 }));
  chairSeat.position.set(0, .54, .72); chairSeat.castShadow = true; chair.add(chairSeat);
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(.74, .78, .12), mat(0x151821, { roughness: .52 }));
  chairBack.position.set(0, .95, 1.02); chairBack.rotation.x = -.12; chairBack.castShadow = true; chair.add(chairBack);
  group.add(chair);

  const person = new THREE.Group();
  person.position.set(0, 0, .36);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.24, 24, 24), mat(0xd6b28f, { roughness: .62 }));
  head.position.set(0, 1.42, .22);
  head.castShadow = true;
  person.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(.252, 16, 16, 0, Math.PI * 2, 0, Math.PI * .55), mat(0x17110d, { roughness: .8 }));
  hair.position.set(0, 1.51, .205); hair.rotation.x = -.2; person.add(hair);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.085, .095, .14, 12), mat(0xd6b28f));
  neck.position.set(0, 1.2, .23); person.add(neck);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.24, .52, 8, 16), mat(0x2f3543, { metalness: .08 }));
  torso.position.set(0, .93, .28);
  torso.rotation.x = -.12;
  torso.castShadow = true;
  person.add(torso);
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .48, 8, 12), mat(0xd6b28f));
  const armR = armL.clone();
  armL.position.set(-.28, .99, .1); armR.position.set(.28, .99, .1);
  armL.rotation.set(-1.1, 0, -.18); armR.rotation.set(-1.1, 0, .18);
  person.add(armL, armR);
  const foreL = new THREE.Mesh(new THREE.CapsuleGeometry(.045, .32, 8, 12), mat(0xd6b28f));
  const foreR = foreL.clone();
  foreL.position.set(-.2, .83, -.02); foreR.position.set(.2, .83, -.02);
  foreL.rotation.set(-1.34, 0, .34); foreR.rotation.set(-1.34, 0, -.34);
  person.add(foreL, foreR);
  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .48, 8, 12), mat(0x1f2430));
  const legR = legL.clone();
  legL.position.set(-.15, .58, .66); legR.position.set(.15, .58, .66);
  legL.rotation.x = -1.18; legR.rotation.x = -1.18;
  person.add(legL, legR);
  group.add(person);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.28, .025, 8, 80), new THREE.MeshBasicMaterial({ color: statusColor[agent.status] || statusColor.idle, transparent: true, opacity: .75 }));
  ring.rotation.x = -Math.PI/2;
  ring.position.y = .035;
  group.add(ring);

  const label = makeTextSprite(`${agent.displayName}\n${agent.role.split('-')[0]}`, { width: 300, height: 86, size: 22, color: '#eaf1ff', bg: 'rgba(5,8,22,.62)' });
  label.position.set(0, 2.28, .12);
  group.add(label);

  const statusLight = new THREE.PointLight(statusColor[agent.status] || statusColor.idle, 3.2, 6);
  statusLight.position.set(0, 1.8, .15);
  group.add(statusLight);

  const deskData = { group, screen, screenGlow, ring, label, statusLight, person, head, torso, armL, armR, foreL, foreR, legL, legR, keyboard, agent };
  agentsById.set(agent.agentId, deskData);
  office.add(group);
  return deskData;
}

function updateDesk(data, agent) {
  data.agent = agent;
  const color = statusColor[agent.status] || statusColor.idle;
  data.ring.material.color.setHex(color);
  data.statusLight.color.setHex(color);
  data.screen.material.emissive.setHex(color);
  data.screenGlow.color.setHex(color);
  data.screenGlow.intensity = agent.status === 'working' ? 3.8 : agent.status === 'stuck' || agent.status === 'timeout' ? 5 : agent.status === 'done' ? 4.2 : .8;
  data.body.material.color.setHex(agent.status === 'idle' ? 0x52627f : color);
}

function layoutAgents(agents) {
  const cols = Math.ceil(Math.sqrt(Math.max(agents.length, 1) * 1.45));
  const gapX = 3.3, gapZ = 2.65;
  const startX = -((cols - 1) * gapX) / 2 + 2;
  return agents.map((a, i) => ({ agent: a, x: startX + (i % cols) * gapX, z: -3.8 + Math.floor(i / cols) * gapZ }));
}

function createController() {
  const g = new THREE.Group();
  g.position.set(-9.8, 0, 2.8);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, .7, 48), mat(0x18213f, { metalness: .12, emissive: 0x281d7a, emissiveIntensity: .18 }));
  base.position.y = .48; base.castShadow = true; g.add(base);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(.54, 48, 48), new THREE.MeshStandardMaterial({ color: 0x9b7cff, emissive: 0x704cff, emissiveIntensity: 1.4, roughness: .2, metalness: .2 }));
  orb.position.y = 1.25; g.add(orb);
  const light = new THREE.PointLight(0x9b7cff, 9, 14); light.position.y = 1.5; g.add(light);
  const label = makeTextSprite('Hermes\n主控台', { width: 260, height: 80, size: 24, bg: 'rgba(8,10,28,.68)' });
  label.position.set(0, 2.25, 0); g.add(label);
  office.add(g);
  return { g, orb };
}
const controller = createController();
const beams = new Map();

function makeBeam(agentId, targetPos, color = 0x4ea1ff) {
  const points = [new THREE.Vector3(-9.8, 1.18, 2.8), new THREE.Vector3((targetPos.x - 9.8)/2, 1.9, (targetPos.z + 2.8)/2), new THREE.Vector3(targetPos.x, 1.15, targetPos.z)];
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, 32, .025, 8, false);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .78 }));
  const pulse = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 16), new THREE.MeshBasicMaterial({ color }));
  office.add(mesh, pulse);
  beams.set(agentId, { mesh, pulse, curve, t: Math.random() });
}

function rebuildAgents(agents) {
  const ids = new Set(agents.map(a => a.agentId));
  for (const [id, data] of agentsById) {
    if (!ids.has(id)) { office.remove(data.group); agentsById.delete(id); }
  }
  const placements = layoutAgents(agents);
  placements.forEach(({ agent, x, z }) => {
    let data = agentsById.get(agent.agentId);
    if (!data) data = createDesk(agent, { x, z });
    data.group.userData.target = new THREE.Vector3(x, 0, z);
    updateDesk(data, agent);
    if (!beams.has(agent.agentId)) makeBeam(agent.agentId, { x, z }, statusColor[agent.status] || statusColor.idle);
  });
  for (const [id, beam] of beams) {
    if (!ids.has(id)) { office.remove(beam.mesh, beam.pulse); beams.delete(id); }
  }
}

async function fetchSnapshot() {
  try {
    const res = await fetch('/api/snapshot', { cache: 'no-store' });
    snapshot = await res.json();
    const channels = snapshot.channelSummary?.channels?.length || 0;
    document.getElementById('subtitle').textContent = `独立 3D 只读监控台 · Hermes ${snapshot.channelSummary?.hermes ?? 0} + OpenClaw ${snapshot.channelSummary?.openclaw ?? 0} · ${channels} 通道 · ${new Date(snapshot.generatedAt).toLocaleTimeString()}`;
    ['total','working','idle','done','stuck'].forEach(k => document.getElementById(`m-${k}`).textContent = snapshot.summary?.[k] ?? 0);
    rebuildAgents(snapshot.agents || []);
    renderHealth(snapshot.health || {});
    renderTimeline(snapshot.events || []);
    renderAgentDetail(snapshot.agents || []);
    renderTaskFlow(snapshot.taskFlow || []);
    renderReceipts(snapshot.blockers || [], snapshot.receipts || []);
    renderStrip(snapshot.agents || []);
  } catch (e) {
    const message = `读取失败：${e.message}`;
    const toast = document.getElementById('toast');
    if (toast) toast.textContent = message;
    else console.error(message, e);
  }
}

function renderHealth(health) {
  const box = document.getElementById('health');
  box.innerHTML = '';
  Object.entries(health).forEach(([name, val]) => {
    const div = document.createElement('div');
    div.className = 'health-item';
    const ok = val?.ok !== false;
    div.innerHTML = `<span>${name}<br><b>${val?.status ?? ''}</b></span><i class="dot ${ok ? '' : 'bad'}"></i>`;
    box.appendChild(div);
  });
}
function renderTimeline(events) {
  const box = document.getElementById('timeline');
  box.innerHTML = events.slice(0, 12).map((e, i) => `<div class="event" style="animation-delay:${Math.min(i*22,220)}ms"><div class="event-head"><span>${e.displayName || e.agentId}</span><span>${statusLabel[e.status] || e.status}</span></div><p>${escapeHtml(e.text || '')}</p></div>`).join('') || '<div class="event"><p>暂无近期回执</p></div>';
}
function statusHex(status) {
  return '#' + (statusColor[status] || statusColor.idle).toString(16).padStart(6, '0');
}
function formatAge(seconds) {
  if (!seconds) return '0s';
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  return `${Math.round(seconds / 3600)}h`;
}
function formatTime(ts) {
  if (!ts) return '暂无';
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return '暂无';
  return d.toLocaleTimeString();
}
function renderAgentDetail(agents) {
  const box = document.getElementById('agent-detail');
  box.innerHTML = agents.map((a) => {
    const c = statusHex(a.status);
    const short = (a.displayName || '?').replace(/ctomall/i, '').replace(/Ctomall/i, '') || a.displayName;
    return `<div class="agent-row" style="--accent:${c}"><div class="avatar" style="color:${c}">${escapeHtml(short.slice(-3))}</div><div><strong>${escapeHtml(a.displayName)} · ${escapeHtml(a.botUsername || '')}</strong><small>${escapeHtml(a.source || 'Agent')} / ${escapeHtml(a.channel || '')} / ${escapeHtml(a.role)} / ${escapeHtml(a.group || '')}</small><small>当前任务：${escapeHtml(a.currentTask || '空闲待命')}</small><small>当前步骤：${escapeHtml(a.currentStep || '暂无近期回执')}</small><small>最近回执：${escapeHtml(formatTime(a.lastSeenAt))} · 用时 ${escapeHtml(formatAge(a.durationSeconds || 0))}</small></div><span class="pill" style="--accent:${c}">● ${statusLabel[a.status] || a.status}</span></div>`;
  }).join('') || '<div class="event"><p>暂无机器人数据</p></div>';
}
function renderTaskFlow(items) {
  const box = document.getElementById('task-flow');
  box.innerHTML = items.slice(0, 18).map((e) => {
    const c = statusHex(e.status);
    return `<div class="flow-item" style="--accent:${c}"><b>${escapeHtml(e.displayName || 'System')}</b> · ${escapeHtml(e.text || '')}<span>${escapeHtml(formatTime(e.ts))} · ${statusLabel[e.status] || e.status}</span></div>`;
  }).join('') || '<div class="event"><p>暂无任务流</p></div>';
}
function renderReceipts(blockers, receipts) {
  const box = document.getElementById('receipt-list');
  const blockerHtml = blockers.length ? blockers.slice(0, 5).map((e) => `<div class="event"><div class="event-head"><span>${escapeHtml(e.displayName || 'System')}</span><span>需要关注</span></div><p>${escapeHtml(e.text || '')}</p></div>`).join('') : '<div class="event"><div class="event-head"><span>阻塞</span><span>正常</span></div><p>暂无阻塞/超时。</p></div>';
  const receiptHtml = receipts.slice(0, 8).map((e) => `<div class="event"><div class="event-head"><span>${escapeHtml(e.displayName || 'System')}</span><span>${statusLabel[e.status] || e.status}</span></div><p>${escapeHtml(e.text || '')}</p></div>`).join('');
  box.innerHTML = blockerHtml + receiptHtml;
}
function renderStrip(agents) {
  const box = document.getElementById('agent-strip');
  box.innerHTML = agents.map(a => {
    const c = statusHex(a.status);
    return `<div class="agent-chip" style="--accent:${c}"><strong>${escapeHtml(a.displayName)} · ${statusLabel[a.status] || a.status}</strong><span>${escapeHtml(a.source || 'Agent')} / ${escapeHtml(a.channel || '')} / ${escapeHtml(a.role)}</span><span>${escapeHtml(a.currentTask || '')}</span><em class="status-badge" style="color:${c}">● ${escapeHtml(a.currentStep || '').slice(0,48)}</em></div>`;
  }).join('');
}
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch])); }

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();
window.addEventListener('pointermove', (ev) => {
  pointer.x = (ev.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(ev.clientY / window.innerHeight) * 2 + 1;
});

function animate(tms) {
  const t = tms / 1000;
  requestAnimationFrame(animate);
  office.rotation.y = Math.sin(t * .12) * .035;
  controller.orb.position.y = 1.25 + Math.sin(t * 2.2) * .08;
  controller.orb.rotation.y += .02;

  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects([...agentsById.values()].map(d => d.group), true);
  hovered = hits[0]?.object?.parent?.userData?.agentId || hits[0]?.object?.userData?.agentId || null;

  for (const [id, data] of agentsById) {
    const agent = data.agent;
    const target = data.group.userData.target;
    if (target) data.group.position.lerp(target, .07);
    const active = agent.status === 'working';
    const stuck = agent.status === 'stuck' || agent.status === 'timeout';
    data.group.scale.lerp(new THREE.Vector3(hovered === id ? 1.08 : 1, hovered === id ? 1.08 : 1, hovered === id ? 1.08 : 1), .08);
    data.ring.rotation.z += active ? .055 : stuck ? .09 : .015;
    data.ring.scale.setScalar(1 + Math.sin(t * (active ? 4 : 2) + data.agent.index) * (active ? .065 : stuck ? .09 : .025));
    data.head.position.y = 1.32 + Math.sin(t * 2 + data.agent.index) * .025;
    if (active) {
      data.armL.rotation.x = -.78 + Math.sin(t * 12 + data.agent.index) * .18;
      data.armR.rotation.x = -.78 + Math.cos(t * 12 + data.agent.index) * .18;
      data.screen.scale.y = 1 + Math.sin(t * 7) * .025;
    } else if (stuck) {
      data.group.position.x += Math.sin(t * 28) * .006;
    }
  }

  for (const [id, beam] of beams) {
    const data = agentsById.get(id);
    if (!data) continue;
    const status = data.agent.status;
    const visible = status === 'working' || status === 'stuck' || status === 'timeout';
    beam.mesh.visible = visible; beam.pulse.visible = visible;
    const c = statusColor[status] || statusColor.idle;
    beam.mesh.material.color.setHex(c); beam.pulse.material.color.setHex(c);
    beam.mesh.material.opacity = status === 'stuck' || status === 'timeout' ? .95 : .72;
    beam.t = (beam.t + (status === 'working' ? .011 : .018)) % 1;
    beam.pulse.position.copy(beam.curve.getPointAt(beam.t));
  }

  camera.position.x = 13 + Math.sin(t * .09) * .8;
  camera.position.z = 18 + Math.cos(t * .08) * .65;
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
fetchSnapshot();
setInterval(fetchSnapshot, 5000);
