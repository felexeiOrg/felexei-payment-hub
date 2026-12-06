import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JioPaymentServiceController } from './jio-payment-service.controller';
import { JioPaymentServiceService } from './jio-payment-service.service';
import { JiopayTransaction } from './entities/jiopay-transaction.entity';
import { JiopayCallback } from './entities/jiopay-callback.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('JIOPAY_DB_HOST') ?? 'localhost',
        port: Number(configService.get<string>('JIOPAY_DB_PORT') ?? 5432),
        username: configService.get<string>('JIOPAY_DB_USER') ?? 'postgres',
        password:
          configService.get<string>('JIOPAY_DB_PASSWORD') ?? 'postgres',
        database:
          configService.get<string>('JIOPAY_DB_NAME') ?? 'felexei_jiopay',
        entities: [JiopayTransaction, JiopayCallback],
        synchronize: ['true', '1', 'yes'].includes(
          String(configService.get<string>('AUTO_CREATE_DB') ?? '').toLowerCase(),
        ),
      }),
    }),
    TypeOrmModule.forFeature([JiopayTransaction, JiopayCallback]),
  ],
  controllers: [JioPaymentServiceController],
  providers: [JioPaymentServiceService],
})
export class JioPaymentServiceModule {}
