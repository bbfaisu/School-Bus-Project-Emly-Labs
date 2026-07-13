import { NestFactory } from '@nestjs/core';
import { RealtimeModule } from './realtime.module';
import * as dotenv from 'dotenv';

dotenv.config({ path: '../../infra/.env' });
dotenv.config();

async function bootstrap() {
  const app = await NestFactory.create(RealtimeModule);
  const port = Number(process.env.PORT || process.env.REALTIME_PORT || 4000);
  await app.listen(port);
  console.log(`SafeBus realtime gateway listening on :${port}`);
}
bootstrap();
