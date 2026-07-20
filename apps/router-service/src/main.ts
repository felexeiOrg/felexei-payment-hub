import { NestFactory } from '@nestjs/core';
import { Transport } from '@nestjs/microservices';
import { RouterServiceModule } from './router-service.module';

async function bootstrap() {
  const app = await NestFactory.createMicroservice(RouterServiceModule, {
    transport: Transport.TCP,
    options: {
      host: process.env.ROUTER_SERVICE_HOST ?? '0.0.0.0',
      port: Number(process.env.ROUTER_SERVICE_PORT ?? 3003),
    },
  });
  await app.listen();
}
bootstrap();
