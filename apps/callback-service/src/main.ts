import { NestFactory } from '@nestjs/core';
import { Transport } from '@nestjs/microservices';
import { CallbackServiceModule } from './callback-service.module';

async function bootstrap() {
  const app = await NestFactory.createMicroservice(CallbackServiceModule, {
    transport: Transport.TCP,
    options: {
      host: process.env.CALLBACK_SERVICE_HOST ?? '0.0.0.0',
      port: Number(process.env.CALLBACK_SERVICE_PORT ?? 3004),
    },
  });
  await app.listen();
}
bootstrap();
