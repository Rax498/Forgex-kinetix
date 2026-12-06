// WebSocket connection to the server, with auto-reconnect.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { HostView, Intent, PlayerView, ServerMessage } from '@app/shared';

type Send = (intent: Intent) => void;

export function useConnection<V extends HostView | PlayerView>(handlers: {
  onOpen: (send: Send) => void;
  onMessage?: (msg: ServerMessage, send: Send) => void;
}) {
  const [view, setView] = useState<V | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const send = useCallback<Send>((intent) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(intent));
  }, []);

  useEffect(() => {
    let closed = false;
    let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      wsRef.current = ws;
      ws.onopen = () => {
        setConnected(true);
        handlersRef.current.onOpen(send);
      };
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data) as ServerMessage;
        if (msg.type === 'view') {
          setView(msg.view as V);
          setError(null);
        }
        if (msg.type === 'error') setError(msg.code);
        handlersRef.current.onMessage?.(msg, send);
      };
      ws.onclose = () => {
        setConnected(false);
        if (!closed) retry = setTimeout(connect, 1000);
      };
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      wsRef.current?.close();
    };
  }, [send]);

  return { view, error, setError, connected, send };
}

/** Seconds left on the current turn, counted down locally. maxMs: never show more than the clock's total. */
export function useCountdown(msLeft: number | undefined, maxMs?: number): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (msLeft == null) return setLeft(0);
    const end = Date.now() + msLeft;
    const cap = maxMs ? Math.ceil(maxMs / 1000) : Infinity;
    const tick = () => setLeft(Math.min(cap, Math.max(0, Math.ceil((end - Date.now()) / 1000))));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [msLeft, maxMs]);
  return left;
}

/** True while the host is still speaking and the clock has not started yet. */
export function useWaiting(msToOpen: number | undefined): boolean {
  const [waiting, setWaiting] = useState(!!msToOpen);
  useEffect(() => {
    if (!msToOpen) return setWaiting(false);
    setWaiting(true);
    const id = setTimeout(() => setWaiting(false), msToOpen);
    return () => clearTimeout(id);
  }, [msToOpen]);
  return waiting;
}
