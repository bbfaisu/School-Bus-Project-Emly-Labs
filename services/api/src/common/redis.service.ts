import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { createClient, RedisClientType } from 'redis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client!: RedisClientType;

  async onModuleInit() {
    this.client = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
    this.client.on('error', (e) => console.error('redis error', e));
    await this.client.connect();
  }

  async onModuleDestroy() {
    if (this.client) await this.client.quit();
  }

  get pub() {
    return this.client;
  }

  // Channel per trip: realtime gateway subscribes to trip:{id}
  tripChannel(tripId: string) {
    return `trip:${tripId}`;
  }

  async publish(tripId: string, event: string, payload: unknown) {
    await this.client.publish(this.tripChannel(tripId), JSON.stringify({ event, payload }));
  }
}
