import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

@Global()
@Module({
  imports: [
    JwtModule.register({
      secret: (() => {
        const s = process.env.JWT_SECRET;
        if (!s && process.env.NODE_ENV === 'production') {
          throw new Error('JWT_SECRET must be set in production');
        }
        return s ?? 'felexei-dev-secret';
      })(),
      signOptions: {
        expiresIn: Number(process.env.JWT_TTL_SECONDS ?? 600) || 600,
      },
    }),
  ],
  exports: [JwtModule],
})
export class AuthJwtModule {}
