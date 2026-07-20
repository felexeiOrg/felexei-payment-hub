import { Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { AUTH_SERVICE_CLIENT } from '@felexei/lib-auth';
import {
  AuthIntrospectRequestDto,
  AuthIntrospectResponseDto,
  AuthIssueTokenRequestDto,
  AuthIssueTokenResponseDto,
} from '@felexei/lib-contracts';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class AuthService {
  constructor(
    @Inject(AUTH_SERVICE_CLIENT) private readonly authClient: ClientProxy,
  ) {}

  issueToken(
    payload: AuthIssueTokenRequestDto,
  ): Promise<AuthIssueTokenResponseDto> {
    return firstValueFrom(
      this.authClient.send<AuthIssueTokenResponseDto>(
        'auth.issue_token',
        payload,
      ),
    );
  }

  introspect(
    payload: AuthIntrospectRequestDto,
  ): Promise<AuthIntrospectResponseDto> {
    return firstValueFrom(
      this.authClient.send<AuthIntrospectResponseDto>(
        'auth.introspect',
        payload,
      ),
    );
  }
}
