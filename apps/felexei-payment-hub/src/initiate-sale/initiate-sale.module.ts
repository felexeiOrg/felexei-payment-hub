import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { AUTH_SERVICE_CLIENT } from '@felexei/lib-auth';
import { InitiateSaleController } from './initiate-sale.controller';
import { InitiateSaleService } from './initiate-sale.service';

@Module({
  imports: [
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
        name: AUTH_SERVICE_CLIENT,
        transport: Transport.TCP,
        options: {
          host: process.env.AUTH_SERVICE_HOST ?? 'localhost',
          port: Number(process.env.AUTH_SERVICE_PORT ?? 3002),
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
  controllers: [InitiateSaleController],
  providers: [InitiateSaleService],
})
export class InitiateSaleModule {}
