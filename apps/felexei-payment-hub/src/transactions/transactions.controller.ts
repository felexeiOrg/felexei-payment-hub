import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { TransactionListRequestDto } from '@felexei/lib-contracts';
import { TransactionsService } from './transactions.service';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  listGet(@Query() query: TransactionListRequestDto, @Req() req: Request) {
    return this.transactionsService.list(query, req.headers.authorization);
  }

  @Post('list')
  listPost(@Body() body: TransactionListRequestDto, @Req() req: Request) {
    return this.transactionsService.list(body, req.headers.authorization);
  }
}
