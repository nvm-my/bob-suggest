import { Server as SocketIOServer } from 'socket.io';
import { createServer } from 'http';
import jwt from 'jsonwebtoken';
import { logger } from '../utils/logger';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';
const WS_PORT = parseInt(process.env.WS_PORT || '3001');

// Create HTTP server for Socket.IO
const httpServer = createServer();

// Create Socket.IO server
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    credentials: true,
  },
});

// Authentication middleware
io.use((socket, next) => {
  const token = socket.handshake.auth.token;

  if (!token) {
    return next(new Error('Authentication error: No token provided'));
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    socket.data.user = decoded;
    next();
  } catch (err) {
    next(new Error('Authentication error: Invalid token'));
  }
});

// Connection handler
io.on('connection', (socket) => {
  const userId = socket.data.user?.id;
  logger.info(`WebSocket client connected: ${socket.id}, User: ${userId}`);

  // Join user-specific room
  if (userId) {
    socket.join(`user:${userId}`);
  }

  // Subscribe to market data
  socket.on('subscribe:market', (symbols: string[]) => {
    logger.info(`User ${userId} subscribed to: ${symbols.join(', ')}`);
    symbols.forEach((symbol) => {
      socket.join(`market:${symbol}`);
    });
    socket.emit('subscribed', { symbols });
  });

  // Unsubscribe from market data
  socket.on('unsubscribe:market', (symbols: string[]) => {
    logger.info(`User ${userId} unsubscribed from: ${symbols.join(', ')}`);
    symbols.forEach((symbol) => {
      socket.leave(`market:${symbol}`);
    });
    socket.emit('unsubscribed', { symbols });
  });

  // Subscribe to order updates
  socket.on('subscribe:orders', () => {
    logger.info(`User ${userId} subscribed to order updates`);
    socket.join(`orders:${userId}`);
    socket.emit('subscribed:orders');
  });

  // Disconnect handler
  socket.on('disconnect', (reason) => {
    logger.info(`WebSocket client disconnected: ${socket.id}, Reason: ${reason}`);
  });

  // Error handler
  socket.on('error', (error) => {
    logger.error(`WebSocket error for ${socket.id}:`, error);
  });
});

// Broadcast market data updates
export const broadcastMarketData = (symbol: string, data: any) => {
  io.to(`market:${symbol}`).emit('market:update', {
    symbol,
    data,
    timestamp: new Date().toISOString(),
  });
};

// Broadcast order updates to specific user
export const broadcastOrderUpdate = (userId: number, order: any) => {
  io.to(`orders:${userId}`).emit('order:update', {
    order,
    timestamp: new Date().toISOString(),
  });
};

// Broadcast to all connected clients
export const broadcastToAll = (event: string, data: any) => {
  io.emit(event, data);
};

// Start WebSocket server
export const startWebSocketServer = () => {
  httpServer.listen(WS_PORT, () => {
    logger.info(`WebSocket server running on port ${WS_PORT}`);
  });
};

// Graceful shutdown
export const closeWebSocketServer = () => {
  return new Promise<void>((resolve) => {
    io.close(() => {
      httpServer.close(() => {
        logger.info('WebSocket server closed');
        resolve();
      });
    });
  });
};

// Start server if run directly
if (require.main === module) {
  startWebSocketServer();
}

export default io;
