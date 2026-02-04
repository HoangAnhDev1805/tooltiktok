import { Server as SocketServer } from 'socket.io';
import { Server as HTTPServer } from 'http';

let io: SocketServer | null = null;

export function initSocketServer(server: HTTPServer) {
  if (io) return io;

  io = new SocketServer(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST']
    }
  });

  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    socket.on('device:register', (data) => {
      socket.join(`device:${data.deviceId}`);
      socket.data.deviceId = data.deviceId;
      io?.emit('devices:update');
    });

    socket.on('device:status', (data) => {
      io?.emit('device:status:update', data);
    });

    socket.on('stats:request', () => {
      socket.emit('stats:update');
    });

    socket.on('device:command', (data) => {
      const { deviceId, command, config } = data;
      io?.to(`device:${deviceId}`).emit('device:command', { command, config });
    });

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
      if (socket.data.deviceId) {
        io?.emit('device:offline', { deviceId: socket.data.deviceId });
      }
    });
  });

  return io;
}

export function getSocketServer(): SocketServer | null {
  return io;
}

export function emitToAll(event: string, data: any) {
  io?.emit(event, data);
}

export function emitToDevice(deviceId: string, event: string, data: any) {
  io?.to(`device:${deviceId}`).emit(event, data);
}
