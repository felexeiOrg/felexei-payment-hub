import { Body, Controller, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { GenerateQrService } from './generate-qr.service';

@Controller('generate-qr')
export class GenerateQrController {
  constructor(private readonly generateQrService: GenerateQrService) {}

  @Post('qr')
  async generateQr(@Body() body: any, @Req() req: Request) {
    return await this.generateQrService.generateQr(
      body,
      req.headers.authorization,
    );
  }

  @Post('status-check')
  async statusCheck(@Body() body: any, @Req() req: Request) {
    return await this.generateQrService.statusCheck(
      body,
      req.headers.authorization,
    );
  }
}
