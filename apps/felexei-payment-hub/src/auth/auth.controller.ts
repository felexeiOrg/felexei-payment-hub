import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { Public } from '@felexei/lib-auth';
import {
  AuthIntrospectRequestDto,
  AuthIssueTokenRequestDto,
} from '@felexei/lib-contracts';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('token')
  issueToken(@Body() payload: AuthIssueTokenRequestDto) {
    return this.authService.issueToken(payload);
  }

  @Public()
  @Post('introspect')
  introspect(@Body() payload: AuthIntrospectRequestDto) {
    return this.authService.introspect(payload);
  }
}
