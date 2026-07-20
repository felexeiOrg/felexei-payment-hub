import { Body, Controller } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import {
  AuthIssueTokenRequestDto,
  AuthIntrospectRequestDto,
} from '@felexei/lib-contracts';
import { AuthServiceService } from './auth-service.service';

@Controller()
export class AuthServiceController {
  constructor(private readonly authServiceService: AuthServiceService) {}

  @MessagePattern('auth.issue_token')
  issueToken(@Body() payload: AuthIssueTokenRequestDto) {
    return this.authServiceService.issueToken(payload);
  }

  @MessagePattern('auth.introspect')
  introspect(@Body() payload: AuthIntrospectRequestDto) {
    return this.authServiceService.introspect(payload.token);
  }
}
