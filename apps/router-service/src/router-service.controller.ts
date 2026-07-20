import { Body, Controller } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { PaymentGenerateQrRequestDto } from '@felexei/lib-contracts';
import { RouterServiceService } from './router-service.service';

@Controller()
export class RouterServiceController {
  constructor(private readonly routerServiceService: RouterServiceService) {}

  @MessagePattern('payments.generate_qr')
  generateQr(@Body() payload: PaymentGenerateQrRequestDto) {
    return this.routerServiceService.generateQr(payload);
  }
}
