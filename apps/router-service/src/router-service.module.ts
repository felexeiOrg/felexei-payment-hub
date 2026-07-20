import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { AuditModule } from '@felexei/lib-audit';
import { RouterServiceController } from './router-service.controller';
import { RouterServiceService } from './router-service.service';

const MERCHANT_SERVICE_CLIENT = 'MERCHANT_SERVICE_CLIENT';
const JIOPAY_CLIENT = 'JIOPAY_CLIENT';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    AuditModule,
    ClientsModule.register([
      {
        name: MERCHANT_SERVICE_CLIENT,
        transport: Transport.TCP,
        options: {
          host: process.env.MERCHANT_SERVICE_HOST ?? 'localhost',
          port: Number(process.env.MERCHANT_SERVICE_PORT ?? 3001),
        },
      },
      {
        name: JIOPAY_CLIENT,
        transport: Transport.TCP,
        options: {
          host: process.env.JIOPAY_SERVICE_HOST ?? 'localhost',
          port: Number(process.env.JIOPAY_SERVICE_PORT ?? 3012),
        },
      },
    ]),
  ],
  controllers: [RouterServiceController],
  providers: [RouterServiceService],
})
export class RouterServiceModule {}
