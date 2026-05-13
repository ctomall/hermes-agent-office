import http from 'node:http';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.AGENT_OFFICE_PORT || process.env.PORT || 8788);
const HOST = process.env.AGENT_OFFICE_HOST || '0.0.0.0';
const GROUP_ID = '-1003894551928';

const OPENCLAW_AGENTS = [
  { agentId: 'ctomall013-a', accountId: 'tg-bot-8', botUsername: '@Ctomall013bot', displayName: 'Ctomall013', role: 'A岗-前端/UI', group: 'Frontend', source: 'OpenClaw', channel: 'Telegram' },
  { agentId: 'ctomall33-b', accountId: 'tg-bot-1', botUsername: '@Ctomall33bot', displayName: 'Ctomall33', role: 'B岗-后端/API/权限', group: 'Backend', source: 'OpenClaw', channel: 'Telegram' },
  { agentId: 'ctomall77-c', accountId: 'tg-bot-2', botUsername: '@Ctomall77bot', displayName: 'Ctomall77', role: 'C岗-QA/回归/浏览器验证', group: 'QA', source: 'OpenClaw', channel: 'Telegram' },
  { agentId: 'ctomall99-d', accountId: 'tg-bot-3', botUsername: '@Ctomall99bot', displayName: 'Ctomall99', role: 'D岗-Odoo/adapter', group: 'Odoo', source: 'OpenClaw', channel: 'Telegram' },
  { agentId: 'ctomall66-e', accountId: 'tg-bot-4', botUsername: '@Ctomall66bot', displayName: 'Ctomall66', role: 'E岗-WhatsApp/Inbox', group: 'Messaging', source: 'OpenClaw', channel: 'Telegram' },
  { agentId: 'ctomall011-f', accountId: 'tg-bot-6', botUsername: '@Ctomall011bot', displayName: 'Ctomall011', role: 'F岗-AI获客/背调', group: 'Acquisition', source: 'OpenClaw', channel: 'Telegram' },
  { agentId: 'ctomall010-g', accountId: 'tg-bot-7', botUsername: '@Ctomall010bot', displayName: 'Ctomall010', role: 'G岗-插件中心/registry', group: 'Plugins', source: 'OpenClaw', channel: 'Telegram' },
  { agentId: 'ctomall88-h', accountId: 'default', botUsername: '@ctomall88bot', displayName: 'ctomall88', role: 'H岗-DevOps/服务/日志/健康', group: 'DevOps', source: 'OpenClaw', channel: 'Telegram' },
  { agentId: 'ctomall012-i', accountId: 'tg-bot-9', botUsername: '@Ctomall012bot', displayName: 'Ctomall012', role: 'I岗-文档/复盘/交付清单', group: 'Docs', source: 'OpenClaw', channel: 'Telegram' },
];

const HERMES_AGENTS = [
  { agentId: 'hermes-main', accountId: 'hermes-api-8643', botUsername: 'API :8643', displayName: 'Hermes 主脑', role: '主控/编排/记忆/技能/工具', group: 'Hermes Core', source: 'Hermes', channel: 'API Server' },
  { agentId: 'hermes-telegram', accountId: 'hermes-telegram', botUsername: 'Telegram DM/群', displayName: 'Hermes Telegram', role: 'Telegram 通道 Agent', group: 'Hermes Channels', source: 'Hermes', channel: 'Telegram' },
  { agentId: 'hermes-weixin', accountId: 'hermes-weixin', botUsername: 'Weixin', displayName: 'Hermes 微信', role: '微信通道 Agent', group: 'Hermes Channels', source: 'Hermes', channel: 'Weixin' },
  { agentId: 'hermes-whatsapp', accountId: 'hermes-whatsapp', botUsername: 'WhatsApp', displayName: 'Hermes WhatsApp', role: 'WhatsApp/Baileys 通道 Agent', group: 'Hermes Channels', source: 'Hermes', channel: 'WhatsApp' },
  { agentId: 'hermes-discord', accountId: 'hermes-discord', botUsername: 'Discord', displayName: 'Hermes Discord', role: 'Discord 通道 Agent', group: 'Hermes Channels', source: 'Hermes', channel: 'Discord' },
  { agentId: 'hermes-slack', accountId: 'hermes-slack', botUsername: 'Slack', displayName: 'Hermes Slack', role: 'Slack 通道 Agent', group: 'Hermes Channels', source: 'Hermes', channel: 'Slack' },
];
const AGENT_MAP = [...HERMES_AGENTS, ...OPENCLAW_AGENTS];

function todayLogPath() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `/tmp/openclaw/openclaw-${y}-${m}-${day}.log`;
}

async function safeReadJson(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

async function tailFile(file, maxBytes = 450000) {
  try {
    const st = await fs.stat(file);
    const fh = await fs.open(file, 'r');
    const len = Math.min(st.size, maxBytes);
    const buf = Buffer.alloc(len);
    await fh.read(buf, 0, len, Math.max(0, st.size - len));
    await fh.close();
    return buf.toString('utf8');
  } catch {
    return '';
  }
}

function parseTimestamp(line) {
  const m = line.match(/(20\d\d-\d\d-\d\d[T\s]\d\d:\d\d:\d\d(?:\.\d+)?(?:[+-]\d\d:?\d\d|Z)?)/);
  return m ? m[1].replace(' ', 'T') : null;
}

function inferStatusFromText(text) {
  const t = text || '';
  if (/stuck[=:]\s*true|卡住|阻塞：\s*(?!无)|timeout|timed out|超时|failed|失败|error|UND_ERR_CONNECT_TIMEOUT/i.test(t)) return 'stuck';
  if (/已完成|完成|complete_message_id|outcome=completed|embedded run done|finished with exit code 0/i.test(t)) return 'done';
  if (/已接收|接收|receive_message_id|embedded run start|message queued|dispatch/i.test(t)) return 'working';
  return 'idle';
}

function redactText(text) {
  return String(text || '')
    .replace(/bot[0-9A-Za-z:_-]{20,}/g, 'bot[REDACTED]')
    .replace(/"id"\s*:\s*\d{5,}/g, '"id":[REDACTED]')
    .replace(/"username"\s*:\s*"[^"]+"/g, '"username":"[REDACTED]"')
    .replace(/"first_name"\s*:\s*"[^"]+"/g, '"first_name":"[REDACTED]"')
    .replace(/"last_name"\s*:\s*"[^"]+"/g, '"last_name":"[REDACTED]"')
    .replace(/https:\/\/api\.telegram\.org\/bot[^\s"']+/g, 'https://api.telegram.org/bot[REDACTED]');
}

function summarizeLine(line, matched, status) {
  const raw = redactText(line.replace(/\s+/g, ' '));
  const name = matched?.displayName || 'System';
  const id = raw.match(/message_id\"?:\s*(\d+)/)?.[1] || raw.match(/message_id[=:\s]+(\d+)/)?.[1];
  if (/receive_message_id|已接收|接收/.test(raw)) return `${name} 已接收任务${id ? ' · msg ' + id : ''}`;
  if (/complete_message_id|已完成|完成|outcome=completed|finished with exit code 0/i.test(raw)) return `${name} 已完成并回执${id ? ' · msg ' + id : ''}`;
  if (/message queued/i.test(raw)) return `${name} 回执已进入 Telegram 队列${id ? ' · msg ' + id : ''}`;
  if (/resolveAgentRoute|routing] match|binding: agentId/i.test(raw)) return `${name} 路由匹配正常`;
  if (/UND_ERR_CONNECT_TIMEOUT|fetch fallback|fetchWithTimeout/i.test(raw)) return `Telegram 网络超时，已启用 IPv4 fallback`;
  if (/telegram update/i.test(raw)) return `${name} 收到群消息更新${id ? ' · msg ' + id : ''}`;
  if (/embedded run start|dispatch/i.test(raw)) return `${name} 开始执行分派任务`;
  if (/timeout|stalled|卡住|阻塞/i.test(raw)) return `${name} ${status === 'stuck' ? '卡住/超时' : '需要关注'}`;
  return raw.slice(0, 150);
}
function extractEvents(logText, extraLogText = '') {
  const lines = `${logText}\n${extraLogText}`.split(/\r?\n/).filter(Boolean).slice(-2600);
  const events = [];
  for (const line of lines) {
    const matched = AGENT_MAP.find((a) => line.includes(a.agentId) || line.includes(a.accountId) || line.includes(a.displayName) || line.includes(a.botUsername?.replace('@', '')) || (a.source === 'Hermes' && new RegExp(a.channel.replace(/\s+.*/, ''), 'i').test(line)));
    if (!matched && !/dispatch|stalled_agent_run|embedded run|message queued|message processed|timeout|telegram update|fetch fallback|gateway|platform|api_server|weixin|wechat|whatsapp|discord|slack|matrix|signal|feishu|dingtalk|email/i.test(line)) continue;
    const status = inferStatusFromText(line);
    events.push({
      ts: parseTimestamp(line) || new Date().toISOString(),
      agentId: matched?.agentId || 'system',
      accountId: matched?.accountId || '',
      displayName: matched?.displayName || 'System',
      status,
      text: summarizeLine(line, matched, status),
      raw: redactText(line.replace(/\s+/g, ' ').slice(0, 260)),
    });
  }
  return events.slice(-80).reverse();
}

async function getProcesses() {
  try {
    const { stdout } = await execFileAsync('bash', ['-lc', "ps -eo pid,etimes,cmd | grep -E 'dispatch_openclaw_agent_to_telegram|run_dispatch_cycle|r16_|r15_|r14_|r13_' | grep -v grep || true"], { timeout: 5000 });
    return stdout.trim().split(/\n/).filter(Boolean).map((line) => {
      const m = line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/);
      return m ? { pid: Number(m[1]), ageSeconds: Number(m[2]), cmd: m[3].slice(0, 260) } : { pid: 0, ageSeconds: 0, cmd: line };
    });
  } catch {
    return [];
  }
}

async function httpProbe(url, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return { ok: res.ok || res.status === 401 || res.status === 403, status: res.status };
  } catch (error) {
    return { ok: false, status: 0, error: String(error?.message || error).slice(0, 120) };
  } finally {
    clearTimeout(timer);
  }
}

async function getHermesPlatformState() {
  const config = await safeReadJson('/tmp/nonexistent-json-never') || {};
  let yamlText = '';
  try { yamlText = await fs.readFile('/home/ollama-1/.hermes/config.yaml', 'utf8'); } catch {}
  const logText = await tailFile('/home/ollama-1/.hermes/logs/gateway.log', 360000);
  const status = {};
  for (const a of HERMES_AGENTS) {
    const key = a.channel.toLowerCase().split(/\s+/)[0];
    const configured = a.agentId === 'hermes-main' || new RegExp(`${key}:|${key}_|${key}`, 'i').test(yamlText);
    const active = a.agentId === 'hermes-main' || new RegExp(`${key}.*(connected|started|listening|message|update|poll|send)|${a.displayName}`, 'i').test(logText);
    status[a.agentId] = { configured, active };
  }
  return { status, logText };
}

async function snapshot() {
  const cyclePath = '/home/ollama-1/.openclaw/dispatch_state/current_cycle.json';
  const cycle = await safeReadJson(cyclePath);
  const logText = await tailFile(todayLogPath());
  const hermesPlatform = await getHermesPlatformState();
  const events = extractEvents(logText, hermesPlatform.logText);
  const processes = await getProcesses();
  const runningText = `${JSON.stringify(cycle || {})}\n${processes.map((p) => p.cmd).join('\n')}\n${events.slice(0, 30).map((e) => e.text).join('\n')}`;
  const now = new Date();

  const agents = AGENT_MAP.map((agent, idx) => {
    const relatedEvents = events.filter((e) => e.agentId === agent.agentId || e.accountId === agent.accountId).slice(0, 12);
    const platformState = hermesPlatform.status?.[agent.agentId] || {};
    const agentPattern = new RegExp(agent.agentId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '|' + agent.accountId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const processRunning = agent.source === 'OpenClaw' && processes.some((p) => agentPattern.test(p.cmd));
    const latest = relatedEvents[0];
    const latestTs = latest?.ts ? new Date(latest.ts) : null;
    const ageMs = latestTs && Number.isFinite(latestTs.getTime()) ? now - latestTs : null;
    const fresh = (ms) => ageMs !== null && ageMs >= 0 && ageMs <= ms;
    const receive = relatedEvents.find((e) => /已接收|接收|receive_message_id|embedded run start/i.test(e.text));
    const complete = relatedEvents.find((e) => /已完成|完成|complete_message_id|outcome=completed|embedded run done|finished with exit code 0/i.test(e.text));
    let status = 'idle';
    if (agent.source === 'Hermes' && !platformState.configured) {
      status = 'offline';
    } else if (processRunning) {
      status = 'working';
    } else if ((latest?.status === 'stuck' || latest?.status === 'timeout') && fresh(30 * 60 * 1000)) {
      status = 'stuck';
    } else if (latest?.status === 'working' && fresh(12 * 60 * 1000) && (!complete || (receive?.ts && complete?.ts && new Date(receive.ts) > new Date(complete.ts)))) {
      status = 'working';
    } else if (latest?.status === 'done' && fresh(4 * 60 * 1000)) {
      status = 'done';
    } else if (agent.source === 'Hermes' && platformState.configured) {
      status = 'idle';
    }
    const currentTask = status === 'working'
      ? (agent.source === 'Hermes' ? `${agent.channel} 正在处理消息/任务` : (cycle?.cycleId || cycle?.name || 'dispatch running'))
      : status === 'done' ? '刚完成，等待下一条小任务'
        : status === 'offline' ? '通道未启用/未连接'
          : status === 'stuck' ? '异常处理中，等待排查'
            : '休息中 / 无任务';
    return {
      ...agent,
      index: idx,
      status,
      currentTask,
      currentStep: latest?.text || (agent.source === 'Hermes' ? `${agent.channel} · ${platformState.configured ? '在线待命' : '配置未启用'}` : '暂无近期回执'),
      lastSeenAt: latest?.ts || null,
      startedAt: status === 'working' && processRunning ? new Date(now.getTime() - Math.max(...processes.map((p) => p.ageSeconds), 0) * 1000).toISOString() : null,
      durationSeconds: status === 'working' && processRunning ? Math.max(...processes.map((p) => p.ageSeconds), 0) : 0,
      receiveMessageId: receive?.text.match(/receive_message_id["'=:\s]+(\d+)/)?.[1] || null,
      completeMessageId: complete?.text.match(/complete_message_id["'=:\s]+(\d+)/)?.[1] || null,
      stuckReason: status === 'stuck' || status === 'timeout' ? latest?.text : '',
      recentEvents: relatedEvents.slice(0, 5),
    };
  });

  const health = {
    openclaw: await httpProbe('http://127.0.0.1:18789/health'),
    hermes: await httpProbe('http://127.0.0.1:8643/v1/models'),
    app8079: await httpProbe('http://127.0.0.1:8079/app/settings/platform'),
    dispatchQueue: { ok: true, status: processes.length ? 'running' : 'idle', count: processes.length },
  };

  const activeAgents = agents.filter((a) => a.status === 'working' || a.status === 'stuck' || a.status === 'timeout');
  const taskFlow = events
    .filter((e) => /已接收|已完成|开始执行|卡住|超时|队列|路由匹配|收到群消息/.test(e.text))
    .slice(0, 18)
    .map((e) => ({ ts: e.ts, agentId: e.agentId, displayName: e.displayName, status: e.status, text: e.text }));
  const receipts = events
    .filter((e) => /msg|回执|队列|收到群消息|已完成|已接收/.test(e.text))
    .slice(0, 18);
  const blockers = events
    .filter((e) => e.status === 'stuck' || /超时|卡住|fallback|网络/.test(e.text))
    .slice(0, 10);

  return {
    ok: true,
    readonly: true,
    service: 'Hermes Agent Office',
    generatedAt: now.toISOString(),
    groupId: GROUP_ID,
    cycle: cycle || { cycleId: 'no-current-cycle', status: processes.length ? 'running' : 'idle' },
    summary: {
      total: agents.length,
      working: agents.filter((a) => a.status === 'working').length,
      idle: agents.filter((a) => a.status === 'idle').length,
      done: agents.filter((a) => a.status === 'done').length,
      stuck: agents.filter((a) => a.status === 'stuck' || a.status === 'timeout').length,
      offline: agents.filter((a) => a.status === 'offline').length,
    },
    agents,
    activeAgents,
    taskFlow,
    receipts,
    blockers,
    events: events.slice(0, 30),
    processes,
    health,
    channelSummary: {
      hermes: HERMES_AGENTS.length,
      openclaw: OPENCLAW_AGENTS.length,
      channels: [...new Set(agents.map((a) => a.channel))],
      sources: { Hermes: HERMES_AGENTS.length, OpenClaw: OPENCLAW_AGENTS.length },
    },
    sources: { cyclePath, logPath: todayLogPath(), hermesGatewayLog: '/home/ollama-1/.hermes/logs/gateway.log' },
  };
}

const API_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Cache-Control, Pragma',
};
const STATIC_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
};

function contentType(file) {
  if (file.endsWith('.html')) return 'text/html; charset=utf-8';
  if (file.endsWith('.js') || file.endsWith('.mjs')) return 'text/javascript; charset=utf-8';
  if (file.endsWith('.css')) return 'text/css; charset=utf-8';
  if (file.endsWith('.json')) return 'application/json; charset=utf-8';
  if (file.endsWith('.svg')) return 'image/svg+xml';
  return 'application/octet-stream';
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, API_HEADERS);
      res.end();
      return;
    }
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/api/snapshot') {
      const data = await snapshot();
      res.writeHead(200, API_HEADERS);
      res.end(JSON.stringify(data));
      return;
    }
    if (url.pathname === '/api/health') {
      res.writeHead(200, API_HEADERS);
      res.end(JSON.stringify({ ok: true, service: 'Hermes Agent Office', port: PORT, host: HOST, lan: 'http://192.168.10.30:8788' }));
      return;
    }
    let rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    rel = rel.replace(/^\/+/, '');
    const file = path.normalize(path.join(PUBLIC, rel));
    const vendor = path.normalize(path.join(ROOT, rel));
    const target = file.startsWith(PUBLIC) && fsSync.existsSync(file) ? file : vendor.startsWith(ROOT) && fsSync.existsSync(vendor) ? vendor : path.join(PUBLIC, 'index.html');
    const body = await fs.readFile(target);
    res.writeHead(200, { 'Content-Type': contentType(target), ...STATIC_HEADERS });
    res.end(body);
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: String(error?.message || error) }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Hermes Agent Office listening on http://${HOST}:${PORT}`);
});
