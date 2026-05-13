# Hermes Agent Office

Hermes Agent Office is a standalone, read-only, real-time monitoring dashboard for a Hermes Agent + OpenClaw multi-agent office.

It visualizes the current dispatch state as a pixel-style 3D headquarters: each agent has a room, current status, movement behavior, and mobile-friendly command cards. The dashboard is designed for operators who want to watch Hermes/OpenClaw agent coordination without touching production systems.

## Highlights

- **Standalone monitor**: runs independently from Hermes, OpenClaw, Odoo, and business applications.
- **Read-only by design**: reads local logs, runtime state, and health endpoints; it does not send messages, write databases, restart Odoo, or modify business records.
- **Fixed monitor port**: defaults to `8788`, configurable by environment variable.
- **Real-time feel**: frontend polls `/api/snapshot` every second with no-store cache headers.
- **15-room agent office**: shows Hermes core/channel agents and OpenClaw Telegram worker agents in a pixel-art headquarters.
- **Unified status mapping**: top metrics, rooms, HUD, mobile cards, and movement rules all use the same normalized agent state.
- **Mobile-first monitor mode**: sticky top metrics, compact 3D floor, fixed current-status pill, summary card, foldable cards, and Agent status filters.
- **Secret redaction**: log summaries redact Telegram bot URLs, large IDs, usernames, and common sensitive patterns before display.
- **No build step required**: plain Node.js HTTP server plus static HTML/CSS/ES modules.

## Screenshot / UI Concept

![Hermes Agent Office dashboard](assets/screenshots/hermes-agent-office-dashboard.png)

The app renders a pixel-art headquarters with:

- Executive/Core room
- Channel offices
- Specialist offices
- Tea room and lounge
- Main entrance
- Agent avatars that move according to their state
- Status HUD and mobile command cards

Mobile layout is not just a scaled desktop view. It prioritizes:

1. overall health summary;
2. current cycle and active agent;
3. blockers and alerts;
4. Agent list with filters;
5. latest task flow.

## Architecture

```text
Browser
  └─ public/index.html + public/pixel-office.mjs
      └─ GET /api/snapshot every 1 second

Node.js server.mjs on :8788
  ├─ reads OpenClaw dispatch state
  ├─ tails OpenClaw logs
  ├─ tails Hermes gateway logs
  ├─ probes local Hermes/OpenClaw health endpoints
  └─ returns normalized read-only JSON snapshot
```

## Project Structure

```text
hermes-agent-office/
├── server.mjs                 # Node.js read-only HTTP server and snapshot collector
├── package.json               # npm scripts and dependencies
├── package-lock.json
├── public/
│   ├── index.html             # Pixel-art UI, responsive CSS, mobile layout
│   ├── pixel-office.mjs       # Dashboard rendering, movement, polling, mobile cards
│   └── app.mjs                # Earlier/auxiliary frontend module
└── vendor/
    └── three.module.js        # Vendored Three.js module if needed by UI experiments
```

## Requirements

- Node.js 18+ recommended
- Linux host with Hermes/OpenClaw logs available locally
- Optional: Hermes API and OpenClaw gateway running locally for richer health status

## Quick Start

```bash
npm install
npm start
```

Open:

```text
http://127.0.0.1:8788
```

LAN access depends on host firewall/network settings. The health endpoint reports the detected LAN URL when available.

## Configuration

Environment variables:

- `AGENT_OFFICE_PORT`: monitor port, default `8788`
- `AGENT_OFFICE_HOST`: listen host, default `0.0.0.0`
- `PORT`: fallback port if `AGENT_OFFICE_PORT` is not set

Example:

```bash
AGENT_OFFICE_HOST=0.0.0.0 AGENT_OFFICE_PORT=8788 npm start
```

## HTTP Endpoints

### `GET /`

Serves the dashboard UI.

### `GET /api/health`

Returns basic monitor health:

```json
{
  "ok": true,
  "service": "Hermes Agent Office",
  "port": 8788,
  "host": "0.0.0.0",
  "lan": "http://192.168.x.x:8788"
}
```

### `GET /api/snapshot`

Returns the normalized real-time dashboard snapshot:

- generated timestamp
- normalized agent list
- summary counts
- channel summary
- latest events
- blockers
- task flow
- current cycle metadata
- local service probes

## Status Model

The monitor normalizes raw logs/processes into a small state model:

- `working`: active process or fresh receive/start event
- `done`: fresh completion event
- `stuck`: timeout, failed, blocked, or error event
- `offline`: configured channel or platform not available
- `idle`: online but no active task

Important: the dashboard does **not** mark an agent as working just because a channel or log exists. Working state must come from a real running dispatch process or fresh task event.

## Mobile Layout

The mobile layout includes:

- sticky top metrics;
- quick anchors: Summary, Headquarters, Agents, Flow;
- summary card with working/idle/alert/channel counts;
- compact 3D floor around 510px high;
- simplified rooms to avoid text clutter;
- foldable blocker, agent, and flow cards;
- Agent filters: All, Working, Idle, Alert;
- fixed bottom status pill.

This makes the page usable as a phone-based operations monitor.

## Verification Checklist

Run before deployment or after edits:

```bash
node --check server.mjs
node --check public/pixel-office.mjs
curl -sS http://127.0.0.1:8788/api/health
curl -sS http://127.0.0.1:8788/api/snapshot
```

Expected behavior:

- server listens on port `8788` unless overridden;
- `/api/health` returns `ok: true`;
- `/api/snapshot` returns agents and a changing timestamp;
- browser page has no horizontal overflow;
- mobile page shows summary, compact headquarters, filters, foldable cards, and 1-second realtime updates.

## Security Notes

- This project is intended as a **read-only monitor**.
- Do not add write actions, message sending, customer outreach, Odoo writes, database writes, or plugin start/stop operations without a separate permission and audit layer.
- Do not commit real tokens, bot tokens, connection strings, pairing codes, or customer private data.
- The server redacts common sensitive Telegram and identity patterns from displayed log snippets.

## Development

```bash
npm install
npm run check
npm start
```

For development on a remote server, keep the monitor process separate from Hermes/OpenClaw/Odoo. Restart only this monitor when changing UI files.

## Roadmap Ideas

- Optional config file for agent definitions instead of hardcoded mappings.
- Dark/light or low-motion mode.
- Export daily operation report as Markdown.
- WebSocket/SSE transport for lower-latency updates.
- Role-based private view for different operators.
- Dockerfile and systemd user service template.

## License

MIT License. See [LICENSE](LICENSE).
