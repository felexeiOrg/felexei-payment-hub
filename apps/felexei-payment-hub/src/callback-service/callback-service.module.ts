import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { AuditModule } from '@felexei/lib-audit';
import { CallbackServiceService } from './callback-service.service';
import { CallbackServiceController } from './callback-service.controller';

@Module({
  imports: [
    AuditModule,
    ClientsModule.register([
      {
        name: 'JIOPAY_CLIENT',
        transport: Transport.TCP,
        options: {
          host: process.env.JIOPAY_SERVICE_HOST ?? 'localhost',
          port: Number(process.env.JIOPAY_SERVICE_PORT ?? 3012),
        },
      },
      {
        name: 'MERCHANT_SERVICE_CLIENT',
        transport: Transport.TCP,
        options: {
          host: process.env.MERCHANT_SERVICE_HOST ?? 'localhost',
          port: Number(process.env.MERCHANT_SERVICE_PORT ?? 3001),
        },
      },
    ]),
  ],
  controllers: [CallbackServiceController],
  providers: [CallbackServiceService],
})
export class CallbackServiceModule {}
