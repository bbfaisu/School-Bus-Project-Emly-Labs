"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisService = void 0;
const common_1 = require("@nestjs/common");
const redis_1 = require("redis");
let RedisService = class RedisService {
    async onModuleInit() {
        this.client = (0, redis_1.createClient)({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
        this.client.on('error', (e) => console.error('redis error', e));
        await this.client.connect();
    }
    async onModuleDestroy() {
        if (this.client)
            await this.client.quit();
    }
    get pub() {
        return this.client;
    }
    // Channel per trip: realtime gateway subscribes to trip:{id}
    tripChannel(tripId) {
        return `trip:${tripId}`;
    }
    async publish(tripId, event, payload) {
        await this.client.publish(this.tripChannel(tripId), JSON.stringify({ event, payload }));
    }
};
exports.RedisService = RedisService;
exports.RedisService = RedisService = __decorate([
    (0, common_1.Injectable)()
], RedisService);
