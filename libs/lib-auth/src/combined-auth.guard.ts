import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import type { Request } from 'express';
import { timingSafeEqual } from 'crypto';
import { AUTH_SERVICE_CLIENT } from './constants';
import { AuthIntrospectResponseDto } from '@felexei/lib-contracts';
import { IS_PUBLIC_KEY } from './public.decorator';
import { IS_INTERNAL_KEY } from './internal.decorator';

const INTERNAL_API_KEY_HEADER = 'x-internal-api-key';

/**
 * Combined guard: handles @Public(), @Internal(), and Bearer token auth.
 * Use as global guard to protect all routes by default.
 */
@Injectable()
export class CombinedAuthGuard implements CanActivate {
  private readonly logger = new Logger(CombinedAuthGuard.name);

  constructor(
    @Inject(AUTH_SERVICE_CLIENT) private readonly authClient: ClientProxy,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const isInternal = this.reflector.getAllAndOverride<boolean>(
      IS_INTERNAL_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isInternal) {
      return this.validateInternalApiKey(context);
    }

    return this.validateAccessToken(context);
  }

  private validateInternalApiKey(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const providedKey = this.getHeader(request, INTERNAL_API_KEY_HEADER);
    const expectedKey = process.env.INTERNAL_API_KEY;

    if (!expectedKey || expectedKey.length < 32) {
      this.logger.warn(
        `[Auth] internal key rejected ${request.method} ${request.originalUrl}: INTERNAL_API_KEY missing or too short`,
      );
      throw new UnauthorizedException(
        'Internal API key is not configured on server',
      );
    }
    if (!providedKey || providedKey.length === 0) {
      this.logger.warn(
        `[Auth] internal key rejected ${request.method} ${request.originalUrl}: missing x-internal-api-key`,
      );
      throw new UnauthorizedException('Missing x-internal-api-key header');
    }
    const providedBuffer = Buffer.from(providedKey, 'utf8');
    const expectedBuffer = Buffer.from(expectedKey, 'utf8');
    if (
      providedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(providedBuffer, expectedBuffer)
    ) {
      this.logger.warn(
        `[Auth] internal key rejected ${request.method} ${request.originalUrl}: key mismatch`,
      );
      throw new UnauthorizedException('Invalid x-internal-api-key');
    }
    return true;
  }

  private async validateAccessToken(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;
    if (!authHeader) {
      this.logger.warn(
        `[Auth] rejected ${request.method} ${request.originalUrl}: missing Authorization Bearer token`,
      );
      throw new UnauthorizedException(
        'Missing Authorization Bearer token. Call POST /v1/api/auth/token first.',
      );
    }
    const token = Array.isArray(authHeader)
      ? authHeader[0]?.replace(/^Bearer\s+/i, '')
      : authHeader.replace(/^Bearer\s+/i, '');
    if (!token) {
      this.logger.warn(
        `[Auth] rejected ${request.method} ${request.originalUrl}: empty Bearer token`,
      );
      throw new UnauthorizedException('Empty Authorization Bearer token');
    }
    try {
      const result = await firstValueFrom(
        this.authClient.send<AuthIntrospectResponseDto>('auth.introspect', {
          token,
        }),
      );
      if (!result?.active) {
        this.logger.warn(
          `[Auth] rejected ${request.method} ${request.originalUrl}: token inactive or invalid`,
        );
        throw new UnauthorizedException('Invalid or inactive access token');
      }
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.warn(
        `[Auth] rejected ${request.method} ${request.originalUrl}: auth.introspect failed (${error instanceof Error ? error.message : 'unknown'})`,
      );
      throw new UnauthorizedException(
        'Unable to validate access token (is auth-service running?)',
      );
    }
  }

  private getHeader(request: Request, name: string): string | undefined {
    const value = request.headers[name];
    if (Array.isArray(value)) {
      return value[0];
    }
    return typeof value === 'string' ? value : undefined;
  }
}

