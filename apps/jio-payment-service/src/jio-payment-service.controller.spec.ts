import { Test, TestingModule } from '@nestjs/testing';
import { JioPaymentServiceController } from './jio-payment-service.controller';
import { JioPaymentServiceService } from './jio-payment-service.service';

describe('JioPaymentServiceController', () => {
  let controller: JioPaymentServiceController;
  const serviceMock = {
    generateQr: jest.fn().mockResolvedValue({ qrString: 'JIOPAY:ORDER:10' }),
    statusCheck: jest.fn().mockResolvedValue('success'),
    saveCallback: jest.fn().mockResolvedValue({ status: 'saved' }),
  };

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [JioPaymentServiceController],
      providers: [{ provide: JioPaymentServiceService, useValue: serviceMock }],
    }).compile();

    controller = app.get<JioPaymentServiceController>(
      JioPaymentServiceController,
    );
  });

  it('delegates generateQr to the service', async () => {
    const result = await controller.generateQr({
      merchantId: 'FEL123',
      orderId: 'ORDER1',
      amount: 10,
      currency: 'INR',
    });
    expect(serviceMock.generateQr).toHaveBeenCalled();
    expect(result.qrString).toBe('JIOPAY:ORDER:10');
  });

  it('delegates saveCallback to the service', async () => {
    const result = await controller.saveCallback({
      idempotencyKey: 'idem-1',
      payload: { foo: 'bar' },
    });
    expect(serviceMock.saveCallback).toHaveBeenCalledWith('idem-1', {
      foo: 'bar',
    });
    expect(result.status).toBe('saved');
  });
});
