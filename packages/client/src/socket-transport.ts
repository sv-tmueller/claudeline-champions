import type { Transport, TransportHandlers } from './net/transport';

// The browser's WebSocket behind the net core's Transport (online design section 9).

export function createSocketTransport(url: string): Transport {
  let handlers: TransportHandlers | null = null;
  let socket: WebSocket | null = null;
  try {
    socket = new WebSocket(url);
  } catch {
    // The browser refuses the address: the same as a connection that closed, after the handlers are set.
    queueMicrotask(() => handlers?.closed());
  }
  if (socket !== null) {
    socket.onopen = () => handlers?.open();
    socket.onmessage = (event) => {
      if (typeof event.data === 'string') handlers?.message(event.data);
    };
    socket.onclose = () => handlers?.closed();
  }
  return {
    send(text) {
      if (socket !== null && socket.readyState === WebSocket.OPEN) socket.send(text);
    },
    close() {
      socket?.close();
    },
    setHandlers(next) {
      handlers = next;
    },
  };
}
