import { Test, TestingModule } from '@nestjs/testing';
import { RouterServiceController } from './router-service.controller';
import { RouterServiceService } from './router-service.service';

describe('RouterServiceController', () => {
  let controller: RouterServiceController;
  const serviceMock = {
    generateQr: jest.fn().mockResolvedValue({ success: true }),
  };

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [RouterServiceController],
      providers: [{ provide: RouterServiceService, useValue: serviceMock }],
    }).compile();

    controller = app.get<RouterServiceController>(RouterServiceController);
  });

  it('delegates generateQr to the service', async () => {
    const result = await controller.generateQr({
      merchantId: 'FEL123',
      orderId: 'ORDER1',
      amount: 10,
      currency: 'INR',
    });
    expect(serviceMock.generateQr).toHaveBeenCalled();
    expect(result.success).toBe(true);
  });
});
