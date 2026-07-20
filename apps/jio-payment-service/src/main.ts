import { NestFactory } from '@nestjs/core';
import { Transport } from '@nestjs/microservices';
import { JioPaymentServiceModule } from './jio-payment-service.module';

async function bootstrap() {
  const app = await NestFactory.createMicroservice(JioPaymentServiceModule, {
    transport: Transport.TCP,
    options: {
      host: process.env.JIOPAY_SERVICE_HOST ?? '0.0.0.0',
      port: Number(process.env.JIOPAY_SERVICE_PORT ?? 3012),
    },
  });
  await app.listen();
}
bootstrap();
