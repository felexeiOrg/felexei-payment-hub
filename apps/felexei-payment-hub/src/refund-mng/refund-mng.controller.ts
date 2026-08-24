import { Body, Controller, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { RefundMngService } from './refund-mng.service';

@Controller('refund-mng')
export class RefundMngController {
  constructor(private readonly refundMngService: RefundMngService) {}

  /** Path typo `initate` is intentional — matches existing client contracts. */
  @Post('initate')
  async initiate(@Body() body: any, @Req() req: Request) {
    return await this.refundMngService.initiate(
      body,
      req.headers.authorization,
    );
  }
}
