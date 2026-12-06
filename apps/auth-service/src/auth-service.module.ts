import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '@felexei/lib-audit';
import { AuthJwtModule, JwtUtils } from '@felexei/lib-auth';
import { AuthServiceController } from './auth-service.controller';
import { AuthServiceService } from './auth-service.service';
import { AuthToken } from './entities/auth-token.entity';
import { AuthRefreshToken } from './entities/auth-refresh-token.entity';

const MERCHANT_SERVICE_CLIENT = 'MERCHANT_SERVICE_CLIENT';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    AuditModule,
    AuthJwtModule,
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.AUTH_DB_HOST ?? 'localhost',
      port: Number(process.env.AUTH_DB_PORT ?? 5432),
      username: process.env.AUTH_DB_USER ?? 'postgres',
      password: process.env.AUTH_DB_PASSWORD ?? 'postgres',
      database: process.env.AUTH_DB_NAME ?? 'felexei_auth',
      entities: [AuthToken, AuthRefreshToken],
      synchronize: ['true', '1', 'yes'].includes(
        String(process.env.AUTO_CREATE_DB ?? '').toLowerCase(),
      ),
    }),
    TypeOrmModule.forFeature([AuthToken, AuthRefreshToken]),
    ClientsModule.register([
      {
        name: MERCHANT_SERVICE_CLIENT,
        transport: Transport.TCP,
        options: {
          host: process.env.MERCHANT_SERVICE_HOST ?? 'localhost',
          port: Number(process.env.MERCHANT_SERVICE_PORT ?? 3001),
        },
      },
    ]),
  ],
  controllers: [AuthServiceController],
  providers: [AuthServiceService, JwtUtils],
})
export class AuthServiceModule {}
