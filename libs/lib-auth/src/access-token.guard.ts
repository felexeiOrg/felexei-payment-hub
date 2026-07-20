import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import type { Request } from 'express';
import { AUTH_SERVICE_CLIENT } from './constants';
import { AuthIntrospectResponseDto } from '@felexei/lib-contracts';

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    @Inject(AUTH_SERVICE_CLIENT) private readonly authClient: ClientProxy,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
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
}
