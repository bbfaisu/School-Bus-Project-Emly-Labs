import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { createClient, RedisClientType } from 'redis';

export interface RedisMsg {
  event: string;
  payload: any;
}

@Injectable()
export class RedisSubService implements OnModuleInit, OnModuleDestroy {
  private sub!: RedisClientType;
  private readonly logger = new Logger(RedisSubService.name);
  private handlers: ((m: RedisMsg) => void)[] = [];

  async onModuleInit() {
    this.sub = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
    this.sub.on('error', (e) => this.logger.error(e));
    await this.sub.connect();
    // All trip channels: trip:<id>
    await this.sub.pSubscribe('trip:*', (message: string) => {
      try {
        const m = JSON.parse(message) as RedisMsg;
        this.handlers.forEach((h) => h(m));
      } catch (e) {
        this.logger.warn(`bad redis msg: ${e}`);
      }
    });
    this.logger.log('Subscribed to trip:*');
  }

  onMessage(h: (m: RedisMsg) => void) {
    this.handlers.push(h);
  }

  async onModuleDestroy() {
    if (this.sub) await this.sub.quit();
  }
}
