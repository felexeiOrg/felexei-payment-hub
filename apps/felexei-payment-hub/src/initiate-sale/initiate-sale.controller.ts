import { Body, Controller, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { PaymentInitiateSaleRequestDto } from '@felexei/lib-contracts';
import { InitiateSaleService } from './initiate-sale.service';

@Controller('initiate-sale')
export class InitiateSaleController {
  constructor(private readonly initiateSaleService: InitiateSaleService) {}

  @Post()
  async initiateSale(
    @Body() body: PaymentInitiateSaleRequestDto,
    @Req() req: Request,
  ) {
    return await this.initiateSaleService.initiateSale(
      body,
      req.headers.authorization,
    );
  }
}
