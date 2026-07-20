import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { InjectRepository } from '@nestjs/typeorm';
import { firstValueFrom } from 'rxjs';
import { Repository } from 'typeorm';
import {
  AuthIssueTokenRequestDto,
  AuthIssueTokenResponseDto,
  AuthIntrospectResponseDto,
} from '@felexei/lib-contracts';
import { AuditService } from '@felexei/lib-audit';
import { JwtUtils } from '@felexei/lib-auth';
import { AuthToken } from './entities/auth-token.entity';
import { AuthRefreshToken } from './entities/auth-refresh-token.entity';

const MERCHANT_SERVICE_CLIENT = 'MERCHANT_SERVICE_CLIENT';

@Injectable()
export class AuthServiceService {
  constructor(
    @InjectRepository(AuthToken)
    private readonly tokenRepo: Repository<AuthToken>,
    @InjectRepository(AuthRefreshToken)
    private readonly refreshTokenRepo: Repository<AuthRefreshToken>,
    private readonly jwtUtils: JwtUtils,
    private readonly auditService: AuditService,
    @Inject(MERCHANT_SERVICE_CLIENT)
    private readonly merchantClient: ClientProxy,
  ) {}

  async issueToken(
    payload: AuthIssueTokenRequestDto,
  ): Promise<AuthIssueTokenResponseDto> {
    const validation = await firstValueFrom(
      this.merchantClient.send<{ valid: boolean }>(
        'merchant.validate_access',
        payload,
      ),
    );

    if (!validation?.valid) {
      throw new UnauthorizedException('Invalid merchant credentials');
    }

    const accessToken = this.jwtUtils.signAccessToken({
      sub: payload.merchantId,
    });

    const ttlSeconds = Number(process.env.JWT_TTL_SECONDS ?? 600) || 600;
    const refreshTtlSeconds =
      Number(process.env.JWT_REFRESH_TTL_SECONDS ?? 86400) || 86400;

    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const refreshExpiresAt = new Date(Date.now() + refreshTtlSeconds * 1000);
    const refreshToken = this.jwtUtils.signRefreshToken(
      { sub: payload.merchantId },
      refreshTtlSeconds,
    );

    const tokenRecord = this.tokenRepo.create({
      merchantId: payload.merchantId,
      token: accessToken,
      expiresAt,
    });

    await this.tokenRepo.save(tokenRecord);
    const refreshRecord = this.refreshTokenRepo.create({
      merchantId: payload.merchantId,
      token: refreshToken,
      expiresAt: refreshExpiresAt,
    });
    await this.refreshTokenRepo.save(refreshRecord);

    this.auditService.emit('auth.token_issued', {
      merchantId: payload.merchantId,
      expiresAt: expiresAt.toISOString(),
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: ttlSeconds,
      refreshToken,
      refreshExpiresIn: refreshTtlSeconds,
    };
  }

  async introspect(token: string): Promise<AuthIntrospectResponseDto> {
    try {
      const payload = this.jwtUtils.verifyAccessToken<{
        sub: string;
        exp: number;
      }>(token);

      const tokenRecord = await this.tokenRepo.findOne({
        where: { token },
      });

      if (!tokenRecord) {
        return { active: false };
      }

      const isExpired = tokenRecord.expiresAt.getTime() <= Date.now();
      if (isExpired) {
        return { active: false };
      }

      const blockedRes = await firstValueFrom(
        this.merchantClient.send<{ blocked?: boolean }>(
          'merchant.get_blocked_status',
          { merchantId: payload.sub },
        ),
      );
      if (blockedRes?.blocked) {
        return { active: false };
      }

      return {
        active: true,
        merchantId: payload.sub,
        exp: payload.exp,
      };
    } catch {
      return { active: false };
    }
  }
}
