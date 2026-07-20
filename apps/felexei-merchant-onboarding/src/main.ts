import { NestFactory } from '@nestjs/core';
import { Transport } from '@nestjs/microservices';
import { FelexeiMerchantOnboardingModule } from './felexei-merchant-onboarding.module';

async function bootstrap() {
  const app = await NestFactory.createMicroservice(
    FelexeiMerchantOnboardingModule,
    {
      transport: Transport.TCP,
      options: {
        host: process.env.MERCHANT_SERVICE_HOST ?? '0.0.0.0',
        port: Number(process.env.MERCHANT_SERVICE_PORT ?? 3001),
      },
    },
  );
  await app.listen();
}
bootstrap();
