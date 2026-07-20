import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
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
      return false;
    }
    if (!providedKey || providedKey.length === 0) {
      return false;
    }
    const providedBuffer = Buffer.from(providedKey, 'utf8');
    const expectedBuffer = Buffer.from(expectedKey, 'utf8');
    if (providedBuffer.length !== expectedBuffer.length) {
      return false;
    }
    return timingSafeEqual(providedBuffer, expectedBuffer);
  }

  private async validateAccessToken(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;
    if (!authHeader) {
      return false;
    }
    const token = Array.isArray(authHeader)
      ? authHeader[0]?.replace('Bearer ', '')
      : authHeader.replace('Bearer ', '');
    if (!token) {
      return false;
    }
    try {
      const result = await firstValueFrom(
        this.authClient.send<AuthIntrospectResponseDto>('auth.introspect', {
          token,
        }),
      );
      return Boolean(result?.active);
    } catch {
      return false;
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
