import { NestFactory } from '@nestjs/core';
import { Transport } from '@nestjs/microservices';
import { AuthServiceModule } from './auth-service.module';

async function bootstrap() {
  const app = await NestFactory.createMicroservice(AuthServiceModule, {
    transport: Transport.TCP,
    options: {
      host: process.env.AUTH_SERVICE_HOST ?? '0.0.0.0',
      port: Number(process.env.AUTH_SERVICE_PORT ?? 3002),
    },
  });
  await app.listen();
}
bootstrap();
