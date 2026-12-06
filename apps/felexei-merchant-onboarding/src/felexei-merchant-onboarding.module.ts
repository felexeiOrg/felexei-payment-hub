import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '@felexei/lib-audit';
import { FelexeiMerchantOnboardingController } from './felexei-merchant-onboarding.controller';
import { FelexeiMerchantOnboardingService } from './felexei-merchant-onboarding.service';
import { Merchant } from './entities/merchant.entity';
import { MerchantCredential } from './entities/merchant-credential.entity';
import { MerchantCallbackUrl } from './entities/merchant-callback-url.entity';
import { MerchantVendorMapping } from './entities/merchant-vendor-mapping.entity';
import { MerchantVendorCredential } from './entities/merchant-vendor-credential.entity';
import { MerchantEventLog } from './entities/merchant-event-log.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    AuditModule,
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.MERCHANT_DB_HOST ?? 'localhost',
      port: Number(process.env.MERCHANT_DB_PORT ?? 5432),
      username: process.env.MERCHANT_DB_USER ?? 'postgres',
      password: process.env.MERCHANT_DB_PASSWORD ?? 'postgres',
      database: process.env.MERCHANT_DB_NAME ?? 'felexei_merchants',
      entities: [
        Merchant,
        MerchantCredential,
        MerchantCallbackUrl,
        MerchantVendorMapping,
        MerchantVendorCredential,
        MerchantEventLog,
      ],
      synchronize: ['true', '1', 'yes'].includes(
        String(process.env.AUTO_CREATE_DB ?? '').toLowerCase(),
      ),
    }),
    TypeOrmModule.forFeature([
      Merchant,
      MerchantCredential,
      MerchantCallbackUrl,
      MerchantVendorMapping,
      MerchantVendorCredential,
      MerchantEventLog,
    ]),
  ],
  controllers: [FelexeiMerchantOnboardingController],
  providers: [FelexeiMerchantOnboardingService],
})
export class FelexeiMerchantOnboardingModule {}
