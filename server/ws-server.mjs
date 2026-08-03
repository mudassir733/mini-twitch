// Phase 4 — the chat server.
//
//   node server/ws-server.mjs        (or: npm run chat)
//
// This is a plain Node process, separate from Next.js, because a WebSocket is a
// connection that stays open for as long as the tab is open. A Next.js route
// handler runs, returns a response, and is done — it has no way to hold that
// connection, and on serverless it is frozen the moment it responds.
import { WebSocketServer } from "ws";

const PORT = Number(process.env.WS_PORT ?? 3001);
const HEARTBEAT_MS = 30_000;

const wss = new WebSocketServer({ port: PORT });

/** @type {WeakMap<import("ws").WebSocket, {name: string, alive: boolean}>} */
const clients = new WeakMap();

let guestCounter = 0;

/** Send a JSON payload to every client whose socket is still open. */
function broadcast(payload) {
  const data = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN) client.send(data);
  }
}

/** Only OPEN sockets count — CLOSING ones would inflate the number. */
function onlineCount() {
  let n = 0;
  for (const client of wss.clients) if (client.readyState === client.OPEN) n++;
  return n;
}

wss.on("connection", (socket, req) => {
  const name = `guest-${String(++guestCounter).padStart(4, "0")}`;
  clients.set(socket, { name, alive: true });

  console.log(`+ ${name} connected from ${req.socket.remoteAddress} (${onlineCount()} online)`);

  // Tell the newcomer who they are, then tell everyone the new head count.
  socket.send(JSON.stringify({ type: "welcome", name, online: onlineCount() }));
  broadcast({ type: "presence", online: onlineCount() });

  socket.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return; // ignore anything that isn't JSON
    }
    if (msg?.type !== "chat") return;

    const text = String(msg.text ?? "").slice(0, 500).trim();
    if (!text) return;

    broadcast({
      type: "chat",
      name: clients.get(socket)?.name ?? "guest",
      text,
      at: Date.now(),
    });
  });

  // Browsers answer a ping automatically. A socket that misses one is gone —
  // half-open connections are invisible otherwise and would keep inflating the
  // online count forever.
  socket.on("pong", () => {
    const state = clients.get(socket);
    if (state) state.alive = true;
  });

  socket.on("close", () => {
    console.log(`- ${clients.get(socket)?.name} left (${onlineCount()} online)`);
    broadcast({ type: "presence", online: onlineCount() });
  });

  socket.on("error", (err) => console.error(`socket error: ${err.message}`));
});

const heartbeat = setInterval(() => {
  for (const socket of wss.clients) {
    const state = clients.get(socket);
    if (state && !state.alive) {
      socket.terminate();
      continue;
    }
    if (state) state.alive = false;
    socket.ping();
  }
}, HEARTBEAT_MS);

wss.on("close", () => clearInterval(heartbeat));

console.log(`
  chat server  ws://localhost:${PORT}
  heartbeat    every ${HEARTBEAT_MS / 1000}s
`);
