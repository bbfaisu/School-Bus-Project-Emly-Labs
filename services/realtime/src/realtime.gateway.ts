import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { RedisSubService } from './redis.sub.service';

const ADMIN_EVENTS = new Set(['alert', 'absent', 'low_battery', 'trip_started']);

@WebSocketGateway({ cors: { origin: '*' }, path: '/socket.io' })
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer() server!: Server;

  constructor(private readonly redis: RedisSubService) {}

  afterInit() {
    this.redis.onMessage((m) => {
      const { event, payload } = m;
      const tripId = payload?.trip_id;
      if (!tripId) return;
      // Fan live updates to everyone watching this trip (parents + driver + admin).
      this.server.to(`trip:${tripId}`).emit(event, payload);
      // Critical safety events also reach the school admin room.
      if (payload.tenant_id && ADMIN_EVENTS.has(event)) {
        this.server.to(`admin:${payload.tenant_id}`).emit(event, payload);
      }
    });
  }

  handleConnection(client: Socket) {
    // ponytail: no auth wall in demo; join rooms explicitly via events below.
  }

  handleDisconnect(client: Socket) {}

  @SubscribeMessage('join_trip')
  joinTrip(@ConnectedSocket() client: Socket, @MessageBody() body: { trip_id: string }) {
    client.join(`trip:${body.trip_id}`);
    return { ok: true };
  }

  @SubscribeMessage('leave_trip')
  leaveTrip(@ConnectedSocket() client: Socket, @MessageBody() body: { trip_id: string }) {
    client.leave(`trip:${body.trip_id}`);
    return { ok: true };
  }

  @SubscribeMessage('join_admin')
  joinAdmin(@ConnectedSocket() client: Socket, @MessageBody() body: { tenant_id: string }) {
    client.join(`admin:${body.tenant_id}`);
    return { ok: true };
  }
}
