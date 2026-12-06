import { Body, Controller } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { VendorGenerateQrRequestDto } from '@felexei/lib-contracts';
import { JioPaymentServiceService } from './jio-payment-service.service';

@Controller()
export class JioPaymentServiceController {
  constructor(
    private readonly jioPaymentServiceService: JioPaymentServiceService,
  ) {}

  @MessagePattern('vendor.generate_qr')
  generateQr(@Body() body: VendorGenerateQrRequestDto) {
    return this.jioPaymentServiceService.generateQr(body);
  }

  @MessagePattern('vendor.status_check')
  statusCheck(@Body() body: any) {
    return this.jioPaymentServiceService.statusCheck(body);
  }

  @MessagePattern('vendor.initiate_refund')
  initiateRefund(@Body() body: any) {
    return this.jioPaymentServiceService.initiateRefund(body);
  }

  @MessagePattern('vendor.initiate_sale')
  initiateSale(@Body() body: any) {
    return this.jioPaymentServiceService.initiateSale(body);
  }

  @MessagePattern('vendor.save_callback')
  saveCallback(
    @Body()
    body: { idempotencyKey: string; payload: Record<string, unknown> },
  ) {
    return this.jioPaymentServiceService.saveCallback(
      body.idempotencyKey,
      body.payload,
    );
  }

  @MessagePattern('vendor.list_transactions')
  listTransactions(@Body() body: any) {
    return this.jioPaymentServiceService.listTransactions(body);
  }
}
