import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import * as dotenv from 'dotenv';

dotenv.config({ path: '../../infra/.env' });
dotenv.config();

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  app.setGlobalPrefix('api');
  const port = Number(process.env.PORT || process.env.API_PORT || 3000);
  await app.listen(port);
  console.log(`SafeBus API listening on :${port}`);
}
bootstrap();
