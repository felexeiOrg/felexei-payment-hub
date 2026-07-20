import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { PgMappingService } from './pg-mapping.service';
import { PgMappingController } from './pg-mapping.controller';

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
  controllers: [PgMappingController],
  providers: [PgMappingService],
})
export class PgMappingModule {}
