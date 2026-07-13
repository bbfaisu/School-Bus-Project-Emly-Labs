"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RealtimeGateway = void 0;
const websockets_1 = require("@nestjs/websockets");
const socket_io_1 = require("socket.io");
const redis_sub_service_1 = require("./redis.sub.service");
const ADMIN_EVENTS = new Set(['alert', 'absent', 'low_battery', 'trip_started']);
let RealtimeGateway = class RealtimeGateway {
    constructor(redis) {
        this.redis = redis;
    }
    afterInit() {
        this.redis.onMessage((m) => {
            const { event, payload } = m;
            const tripId = payload?.trip_id;
            if (!tripId)
                return;
            // Fan live updates to everyone watching this trip (parents + driver + admin).
            this.server.to(`trip:${tripId}`).emit(event, payload);
            // Critical safety events also reach the school admin room.
            if (payload.tenant_id && ADMIN_EVENTS.has(event)) {
                this.server.to(`admin:${payload.tenant_id}`).emit(event, payload);
            }
        });
    }
    handleConnection(client) {
        // ponytail: no auth wall in demo; join rooms explicitly via events below.
    }
    handleDisconnect(client) { }
    joinTrip(client, body) {
        client.join(`trip:${body.trip_id}`);
        return { ok: true };
    }
    leaveTrip(client, body) {
        client.leave(`trip:${body.trip_id}`);
        return { ok: true };
    }
    joinAdmin(client, body) {
        client.join(`admin:${body.tenant_id}`);
        return { ok: true };
    }
};
exports.RealtimeGateway = RealtimeGateway;
__decorate([
    (0, websockets_1.WebSocketServer)(),
    __metadata("design:type", socket_io_1.Server)
], RealtimeGateway.prototype, "server", void 0);
__decorate([
    (0, websockets_1.SubscribeMessage)('join_trip'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], RealtimeGateway.prototype, "joinTrip", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('leave_trip'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], RealtimeGateway.prototype, "leaveTrip", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('join_admin'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], RealtimeGateway.prototype, "joinAdmin", null);
exports.RealtimeGateway = RealtimeGateway = __decorate([
    (0, websockets_1.WebSocketGateway)({ cors: { origin: '*' }, path: '/socket.io' }),
    __metadata("design:paramtypes", [redis_sub_service_1.RedisSubService])
], RealtimeGateway);
