"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var RedisSubService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisSubService = void 0;
const common_1 = require("@nestjs/common");
const redis_1 = require("redis");
let RedisSubService = RedisSubService_1 = class RedisSubService {
    constructor() {
        this.logger = new common_1.Logger(RedisSubService_1.name);
        this.handlers = [];
    }
    async onModuleInit() {
        this.sub = (0, redis_1.createClient)({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
        this.sub.on('error', (e) => this.logger.error(e));
        await this.sub.connect();
        // All trip channels: trip:<id>
        await this.sub.pSubscribe('trip:*', (message) => {
            try {
                const m = JSON.parse(message);
                this.handlers.forEach((h) => h(m));
            }
            catch (e) {
                this.logger.warn(`bad redis msg: ${e}`);
            }
        });
        this.logger.log('Subscribed to trip:*');
    }
    onMessage(h) {
        this.handlers.push(h);
    }
    async onModuleDestroy() {
        if (this.sub)
            await this.sub.quit();
    }
};
exports.RedisSubService = RedisSubService;
exports.RedisSubService = RedisSubService = RedisSubService_1 = __decorate([
    (0, common_1.Injectable)()
], RedisSubService);
