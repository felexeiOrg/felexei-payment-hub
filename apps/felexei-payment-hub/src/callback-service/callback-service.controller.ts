import { Body, Controller, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { Public } from '@felexei/lib-auth';
import { CallbackServiceService } from './callback-service.service';

@Controller()
export class CallbackServiceController {
  constructor(
    private readonly callbackServiceService: CallbackServiceService,
  ) {}

  @Public()
  @Post('/jiopay-callback')
  handleJiopayCallback(
    @Req() request: Request,
    @Body() body: Record<string, unknown>,
  ) {
    return this.callbackServiceService.handleJiopayCallback(request, body);
  }

  @Public()
  @Post('/generate-qr/callback/jiopay')
  handleJiopayGenerateQrCallback(
    @Req() request: Request,
    @Body() body: Record<string, unknown>,
  ) {
    return this.callbackServiceService.handleJiopayCallback(request, body);
  }
}
