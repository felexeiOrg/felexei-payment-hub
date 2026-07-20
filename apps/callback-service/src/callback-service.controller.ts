import { Controller } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { CallbackServiceService } from './callback-service.service';

@Controller()
export class CallbackServiceController {
  constructor(private readonly callbackServiceService: CallbackServiceService) {}

  @MessagePattern({ cmd: 'callback.getHello' })
  getHello(): string {
    return this.callbackServiceService.getHello();
  }
}
