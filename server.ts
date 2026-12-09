import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ClientMeta {
  clientId: string;
  role: string;
  uid: string;
  phones: Set<string>;
  orderIds: Set<string>;
  isAlive: boolean;
}

interface RelayOrderPayload {
  id?: string;
  customerUid?: string;
  phone?: string;
  assignedDeliveryUid?: string;
}

interface IncomingWsMessage {
  type?: string;
  eventId?: string;
  senderClientId?: string;
  clientId?: string;
  role?: string;
  uid?: string;
  phones?: string[];
  orderIds?: string[];
  order?: RelayOrderPayload;
  previousStatus?: string;
  nextStatus?: string;
  reservation?: unknown;
}

function normalizePhone(raw?: string): string {
  if (!raw) return '';
  let digits = String(raw).replace(/[^\d]/g, '');
  if (digits.startsWith('20') && digits.length >= 12) {
    digits = digits.slice(2);
  }
  if (digits.length === 10 && digits.startsWith('1')) {
    digits = `0${digits}`;
  }
  return digits;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const clients = new Map<WebSocket, ClientMeta>();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, connectedClients: clients.size });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const parsed = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (parsed.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    clients.set(ws, {
      clientId: '',
      role: 'guest',
      uid: '',
      phones: new Set<string>(),
      orderIds: new Set<string>(),
      isAlive: true,
    });

    ws.on('pong', () => {
      const meta = clients.get(ws);
      if (meta) meta.isAlive = true;
    });

    ws.on('message', (raw) => {
      let msg: IncomingWsMessage;
      try {
        msg = JSON.parse(raw.toString()) as IncomingWsMessage;
      } catch {
        return;
      }

      const meta = clients.get(ws);
      if (!meta || !msg.type) return;

      if (msg.type === 'register') {
        meta.clientId = String(msg.clientId || meta.clientId || '');
        meta.role = String(msg.role || 'guest');
        meta.uid = String(msg.uid || '');
        meta.phones = new Set(
          (Array.isArray(msg.phones) ? msg.phones : []).map(normalizePhone).filter(Boolean)
        );
        meta.orderIds = new Set(
          (Array.isArray(msg.orderIds) ? msg.orderIds : []).map((id) => String(id)).filter(Boolean)
        );
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'registered', clientId: meta.clientId }));
        }
        return;
      }

      if (
        msg.type === 'order:created' ||
        msg.type === 'order:status_changed' ||
        msg.type === 'order:updated' ||
        msg.type === 'reservation:created'
      ) {
        const serialized = JSON.stringify(msg);
        const order = msg.order;
        const orderPhone = normalizePhone(order?.phone);

        for (const [targetWs, targetMeta] of clients.entries()) {
          if (targetWs === ws || targetWs.readyState !== WebSocket.OPEN) continue;

          const isStaffCashierAdmin =
            targetMeta.role === 'cashier' || targetMeta.role === 'admin';

          if (msg.type === 'order:created' || msg.type === 'reservation:created') {
            if (isStaffCashierAdmin) {
              targetWs.send(serialized);
            }
            continue;
          }

          const isAssignedDelivery =
            targetMeta.role === 'delivery' &&
            Boolean(order?.assignedDeliveryUid) &&
            order?.assignedDeliveryUid === targetMeta.uid;

          const isMatchingCustomer =
            Boolean(order?.customerUid && targetMeta.uid && order.customerUid === targetMeta.uid) ||
            Boolean(orderPhone && targetMeta.phones.has(orderPhone)) ||
            Boolean(order?.id && targetMeta.orderIds.has(order.id));

          if (isStaffCashierAdmin || isAssignedDelivery || isMatchingCustomer) {
            targetWs.send(serialized);
          }
        }
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
    });

    ws.on('error', () => {
      clients.delete(ws);
    });
  });

  const heartbeat = setInterval(() => {
    for (const [ws, meta] of clients.entries()) {
      if (!meta.isAlive) {
        clients.delete(ws);
        ws.terminate();
        continue;
      }
      meta.isAlive = false;
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, 30_000);

  httpServer.on('close', () => {
    clearInterval(heartbeat);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          server: httpServer,
          path: '/vite-hmr',
        },
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
