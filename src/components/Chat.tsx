"use client";

import * as React from "react";

type ServerMessage =
  | { type: "welcome"; name: string; online: number }
  | { type: "presence"; online: number }
  | { type: "chat"; name: string; text: string; at: number };

type ChatLine = { id: number; name: string; text: string; at: number };

type Status = "connecting" | "open" | "reconnecting" | "closed";

const STATUS_LABEL: Record<Status, string> = {
  connecting: "connecting…",
  open: "connected",
  reconnecting: "reconnecting…",
  closed: "disconnected",
};

const STATUS_DOT: Record<Status, string> = {
  connecting: "bg-amber-400",
  open: "bg-emerald-400",
  reconnecting: "bg-amber-400",
  closed: "bg-red-500",
};

function wsUrl() {
  if (process.env.NEXT_PUBLIC_WS_URL) return process.env.NEXT_PUBLIC_WS_URL;
  // Same host the page came from, so this also works from a phone on the LAN.
  return `ws://${window.location.hostname}:3001`;
}

export function Chat() {
  const socketRef = React.useRef<WebSocket | null>(null);
  const retryRef = React.useRef(0);
  const timerRef = React.useRef<number | null>(null);
  const closedByUsRef = React.useRef(false);
  const lineIdRef = React.useRef(0);
  const listRef = React.useRef<HTMLDivElement>(null);

  const [status, setStatus] = React.useState<Status>("connecting");
  const [online, setOnline] = React.useState(0);
  const [me, setMe] = React.useState<string | null>(null);
  const [lines, setLines] = React.useState<ChatLine[]>([]);
  const [draft, setDraft] = React.useState("");

  React.useEffect(() => {
    closedByUsRef.current = false;

    const connect = () => {
      setStatus(retryRef.current === 0 ? "connecting" : "reconnecting");

      const socket = new WebSocket(wsUrl());
      socketRef.current = socket;

      socket.onopen = () => {
        retryRef.current = 0;
        setStatus("open");
      };

      socket.onmessage = (event) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(event.data as string);
        } catch {
          return;
        }
        if (msg.type === "welcome") {
          setMe(msg.name);
          setOnline(msg.online);
        } else if (msg.type === "presence") {
          setOnline(msg.online);
        } else if (msg.type === "chat") {
          setLines((prev) =>
            [
              ...prev,
              { id: lineIdRef.current++, name: msg.name, text: msg.text, at: msg.at },
            ].slice(-200),
          );
        }
      };

      socket.onclose = () => {
        if (closedByUsRef.current) return;
        setStatus("reconnecting");
        // Back off so a server that is down doesn't get hammered: 1s, 2s, 4s…
        // capped at 10s.
        const delay = Math.min(1000 * 2 ** retryRef.current, 10_000);
        retryRef.current += 1;
        timerRef.current = window.setTimeout(connect, delay);
      };

      // An error is always followed by a close event, so reconnecting is
      // handled there — this just stops the console noise.
      socket.onerror = () => socket.close();
    };

    connect();

    return () => {
      closedByUsRef.current = true;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      socketRef.current?.close();
    };
  }, []);

  // Keep the newest message in view.
  React.useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    const socket = socketRef.current;
    if (!text || socket?.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: "chat", text }));
    setDraft("");
  }

  return (
    <aside className="flex h-112 flex-col rounded-xl border border-neutral-800 bg-neutral-950 lg:h-136">
      <header className="flex items-center gap-2 border-b border-neutral-800 px-3 py-2">
        <span className={`size-2 rounded-full ${STATUS_DOT[status]}`} />
        <span className="text-xs text-neutral-400">{STATUS_LABEL[status]}</span>
        <span className="ml-auto text-xs text-neutral-400">
          <span className="font-mono text-neutral-100">{online}</span> online
        </span>
      </header>

      <div ref={listRef} className="flex-1 overflow-y-auto p-3 text-sm">
        {lines.length === 0 && (
          <p className="text-xs text-neutral-600">
            No messages yet. Open this page in a second tab and talk to yourself.
          </p>
        )}
        {lines.map((line) => (
          <p key={line.id} className="mb-1 leading-snug wrap-break-word">
            <span
              className={
                line.name === me
                  ? "font-semibold text-violet-400"
                  : "font-semibold text-sky-400"
              }
            >
              {line.name}
            </span>
            <span className="text-neutral-500">: </span>
            <span className="text-neutral-200">{line.text}</span>
          </p>
        ))}
      </div>

      <form onSubmit={send} className="flex gap-2 border-t border-neutral-800 p-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={status === "open" ? `Chat as ${me ?? "…"}` : "Waiting for the server…"}
          disabled={status !== "open"}
          maxLength={500}
          className="min-w-0 flex-1 rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-sm text-neutral-100 outline-none placeholder:text-neutral-600 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={status !== "open" || !draft.trim()}
          className="rounded-md bg-violet-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </aside>
  );
}
