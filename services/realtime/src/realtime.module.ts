import { Module } from '@nestjs/common';
import { RedisSubService } from './redis.sub.service';
import { RealtimeGateway } from './realtime.gateway';

@Module({
  providers: [RedisSubService, RealtimeGateway],
})
export class RealtimeModule {}
