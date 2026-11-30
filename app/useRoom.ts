/**
 * Connects this phone to a room on the server and keeps the latest state.
 * PartySocket reconnects automatically if the phone locks or loses signal;
 * because we reuse the same player id, the server gives us our seat back.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import PartySocket from "partysocket";
import type { ClientMsg, ErrorCode, Lang, RoomView, ServerMsg } from "../shared/types";
import { currentToken } from "./account";

// ---- Small, safe wrappers around localStorage (it can be blocked) ----
export function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: fine, we just won't remember it */
  }
}

/** Random id. crypto.randomUUID only exists on https and localhost, so phones
 *  testing over Wi-Fi (http://192.168.x.x) need this fallback. */
function randomId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

let memoryId: string | null = null;
/**
 * A stable id for this browser tab, so refreshing or reconnecting keeps your seat.
 * Kept per tab (sessionStorage), so several tabs on one computer count as
 * different players, which makes testing alone possible.
 */
export function playerId(): string {
  try {
    const stored = sessionStorage.getItem("sahra.playerId");
    if (stored) return stored;
    memoryId ??= randomId();
    sessionStorage.setItem("sahra.playerId", memoryId);
    return memoryId;
  } catch {
    memoryId ??= randomId();
    return memoryId;
  }
}

/** Room codes are 4 digits: easy to type on any keyboard, Arabic or English. */
export function newRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export interface Session {
  code: string;
  name: string;
  lang: Lang;
  create: boolean;
  avatar?: string; // Google picture when signed in
}

export type Status = "connecting" | "open" | "reconnecting";

export function useRoom(session: Session | null, onError: (code: ErrorCode) => void) {
  const [state, setState] = useState<RoomView | null>(null);
  const [status, setStatus] = useState<Status>("connecting");
  const [clockOffset, setClockOffset] = useState(0);
  const socketRef = useRef<PartySocket | null>(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  /** Screens that want the extra messages (Draw relay's strokes) listen here. */
  const listeners = useRef(new Set<(msg: ServerMsg) => void>());

  useEffect(() => {
    if (!session) return;
    setState(null);
    setStatus("connecting");

    const socket = new PartySocket({
      host: window.location.host,
      protocol: window.location.protocol === "https:" ? "wss" : "ws",
      room: session.code,
      id: playerId(),
    });
    socketRef.current = socket;

    socket.addEventListener("open", async () => {
      setStatus("open");
      const s = sessionRef.current;
      if (!s) return;
      // Signed-in players send their login so the room can save their results.
      const token = await currentToken().catch(() => null);
      const join: ClientMsg = {
        type: "join",
        name: s.name,
        lang: s.lang,
        create: s.create,
        ...(token ? { token } : {}),
        ...(s.avatar ? { avatar: s.avatar } : {}),
      };
      socket.send(JSON.stringify(join));
    });
    socket.addEventListener("close", () => setStatus("reconnecting"));
    socket.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data) as ServerMsg;
      if (msg.type === "state") {
        setClockOffset(msg.state.serverNow - Date.now());
        setState(msg.state);
      } else if (msg.type === "error") {
        onErrorRef.current(msg.code);
      } else {
        for (const fn of listeners.current) fn(msg);
      }
    });

    return () => {
      socket.close();
      socketRef.current = null;
    };
    // Reconnect only when the room code changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.code]);

  const send = useCallback((msg: ClientMsg) => {
    socketRef.current?.send(JSON.stringify(msg));
  }, []);

  const listen = useCallback((fn: (msg: ServerMsg) => void) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  return { state, status, clockOffset, send, listen };
}
