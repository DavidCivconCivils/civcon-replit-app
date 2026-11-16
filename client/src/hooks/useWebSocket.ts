import { useEffect, useState } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { useQueryClient } from '@tanstack/react-query';

export interface WebSocketMessage {
  type: string;
  data?: any;
  [key: string]: any;
}

type Listener = (message: WebSocketMessage) => void;

const listeners = new Set<Listener>();

// Other hooks (e.g. deploy detection) listen on the one shared socket instead
// of opening their own.
export function subscribeToServerEvents(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const BASE_RECONNECT_MS = 1000;
const MAX_RECONNECT_MS = 60_000;

function invalidateForMessage(queryClient: QueryClient, message: WebSocketMessage) {
  switch (message.type) {
    case 'email_queued':
    case 'email_sent':
    case 'email_sent_immediate':
    case 'email_failed':
    case 'email_queue_deleted':
      queryClient.invalidateQueries({ queryKey: ['/api/email-queue'] });
      queryClient.invalidateQueries({ queryKey: ['/api/email-queue/stats'] });
      queryClient.invalidateQueries({ queryKey: ['/api/email-logs'] });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders/email-status'] });
      break;

    case 'notification_created':
      queryClient.invalidateQueries({ queryKey: ['/api/notifications'] });
      queryClient.invalidateQueries({ queryKey: ['/api/notifications/unread-count'] });
      break;

    case 'requisition_updated':
    case 'requisition_created':
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      queryClient.invalidateQueries({ queryKey: ['/api/outstanding'] });
      break;

    case 'purchase_order_updated':
    case 'purchase_order_created':
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/outstanding'] });
      break;

    case 'EMERGENCY_PO_CREATED':
    case 'emergency_po_created':
      queryClient.invalidateQueries({ queryKey: ['/api/emergency-pos'] });
      queryClient.invalidateQueries({ queryKey: ['/api/emergency-pos/quota'] });
      queryClient.invalidateQueries({ queryKey: ['/api/emergency-pos/weekly-usage'] });
      break;

    case 'catalog_updated':
      queryClient.invalidateQueries({ queryKey: ['/api/catalog/items'] });
      queryClient.invalidateQueries({
        predicate: query =>
          Array.isArray(query.queryKey) &&
          query.queryKey[0] === '/api/suppliers' &&
          query.queryKey[2] === 'items'
      });
      break;

    case 'tracking_event':
      queryClient.invalidateQueries({ queryKey: ['/api/tracking'] });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders/email-status'] });
      queryClient.invalidateQueries({ predicate: query =>
        query.queryKey[0] === '/api/purchase-orders' &&
        typeof query.queryKey[1] === 'string' &&
        query.queryKey[1].includes('email-tracking')
      });
      break;

    default:
      break;
  }
}

// Opens one live-update socket for the tab while `enabled` (i.e. signed in).
// Mount it once, near the root. Reconnects with exponential backoff and stops
// for good when disabled or unmounted.
export function useWebSocket(enabled: boolean) {
  const [isConnected, setIsConnected] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;

    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    let stopped = false;
    let helloCount = 0;

    const scheduleReconnect = () => {
      if (stopped) return;
      const delay = Math.min(MAX_RECONNECT_MS, BASE_RECONNECT_MS * 2 ** attempts);
      attempts += 1;
      reconnectTimer = setTimeout(connect, delay + Math.random() * 500);
    };

    function connect() {
      if (stopped) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      try {
        socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
      } catch {
        scheduleReconnect();
        return;
      }

      socket.onopen = () => {
        attempts = 0;
        setIsConnected(true);
      };

      socket.onmessage = (event) => {
        let message: WebSocketMessage;
        try {
          message = JSON.parse(event.data);
        } catch {
          return;
        }
        if (!message || typeof message.type !== 'string') return;
        if (message.type === 'server_hello') {
          // On a reconnect, events may have been missed while we were away.
          if (helloCount > 0) queryClient.invalidateQueries();
          helloCount += 1;
        }
        invalidateForMessage(queryClient, message);
        listeners.forEach((listener) => {
          try {
            listener(message);
          } catch {
            // A faulty listener must not break live updates for the others.
          }
        });
      };

      socket.onclose = () => {
        setIsConnected(false);
        socket = null;
        scheduleReconnect();
      };

      // onclose follows every error; reconnecting is handled there.
      socket.onerror = () => {};
    }

    connect();

    return () => {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
      setIsConnected(false);
    };
  }, [enabled, queryClient]);

  return { isConnected };
}
