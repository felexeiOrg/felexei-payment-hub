import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { CombinedAuthGuard, AUTH_SERVICE_CLIENT } from '@felexei/lib-auth';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { MerchantOnboardingModule } from './merchant-onboarding/merchant-onboarding.module';
import { PgMappingModule } from './pg-mapping/pg-mapping.module';
import { AuthModule } from './auth/auth.module';
import { GenerateQrModule } from './generate-qr/generate-qr.module';
import { CallbackServiceModule } from './callback-service/callback-service.module';
import { RefundMngModule } from './refund-mng/refund-mng.module';
import { InitiateSaleModule } from './initiate-sale/initiate-sale.module';
import { TransactionsModule } from './transactions/transactions.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ClientsModule.registerAsync([
      {
        name: AUTH_SERVICE_CLIENT,
        useFactory: () => ({
          transport: Transport.TCP,
          options: {
            host: process.env.AUTH_SERVICE_HOST ?? 'localhost',
            port: Number(process.env.AUTH_SERVICE_PORT ?? 3002),
          },
        }),
      },
    ]),
    MerchantOnboardingModule,
    PgMappingModule,
    AuthModule,
    GenerateQrModule,
    InitiateSaleModule,
    RefundMngModule,
    CallbackServiceModule,
    TransactionsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: CombinedAuthGuard },
  ],
})
export class AppModule {}
