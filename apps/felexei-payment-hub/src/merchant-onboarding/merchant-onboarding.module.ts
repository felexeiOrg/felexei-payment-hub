import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { MerchantOnboardingService } from './merchant-onboarding.service';
import { MerchantOnboardingController } from './merchant-onboarding.controller';

@Module({
  imports: [
    ClientsModule.register([
      {
        name: 'MERCHANT_ONBOARDING_CLIENT',
        transport: Transport.TCP,
        options: {
          host: process.env.MERCHANT_SERVICE_HOST ?? 'localhost',
          port: Number(process.env.MERCHANT_SERVICE_PORT ?? 3001),
        },
      },
    ]),
  ],
  controllers: [MerchantOnboardingController],
  providers: [MerchantOnboardingService],
  exports: [ClientsModule],
})
export class MerchantOnboardingModule {}
