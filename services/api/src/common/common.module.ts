import { Module, Global } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { DbService } from './db.service';
import { RedisService } from './redis.service';
import { AiService } from './ai.service';
import { JwtAuthGuard } from './jwt-auth.guard';

@Global()
@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET || 'change-me-in-prod',
      signOptions: { expiresIn: process.env.JWT_EXPIRES_IN || '12h' },
    }),
  ],
  providers: [DbService, RedisService, AiService, JwtAuthGuard],
  exports: [DbService, RedisService, AiService, JwtAuthGuard],
})
export class CommonModule {}
