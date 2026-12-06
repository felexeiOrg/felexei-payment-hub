import { Test, TestingModule } from '@nestjs/testing';
import { JioPaymentServiceController } from './jio-payment-service.controller';
import { JioPaymentServiceService } from './jio-payment-service.service';

describe('JioPaymentServiceController', () => {
  let controller: JioPaymentServiceController;
  const serviceMock = {
    generateQr: jest.fn().mockResolvedValue({ qrString: 'JIOPAY:ORDER:10' }),
    statusCheck: jest.fn().mockResolvedValue('success'),
    initiateRefund: jest.fn().mockResolvedValue({
      success: true,
      status: 'INITIATED',
      code: '00',
      message: 'Refund initiated successfully',
      data: {
        felexeiTransactionId: 'FEL202608240000000001',
        merchantOrderId: 'ORDER-1',
        refundId: 'REF202608240000000001',
        amount: 10,
      },
    }),
    saveCallback: jest.fn().mockResolvedValue({ status: 'saved' }),
    listTransactions: jest.fn().mockResolvedValue({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
    }),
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

  it('delegates listTransactions to the service', async () => {
    const result = await controller.listTransactions({
      merchantId: 'MID-1',
      felexeiTransactionId: 'FEL202612060000000001',
    });
    expect(serviceMock.listTransactions).toHaveBeenCalled();
    expect(result.total).toBe(0);
  });

  it('delegates initiateRefund to the service', async () => {
    const result = await controller.initiateRefund({
      vendorMerchantId: 'JP2001100061034',
      vendorAccessKey: 'test-secret-key-20chars',
      felexeiTransactionId: 'FEL202608240000000001',
      amount: '10.00',
    });
    expect(serviceMock.initiateRefund).toHaveBeenCalled();
    expect(result.data.refundId).toBe('REF202608240000000001');
  });
});
