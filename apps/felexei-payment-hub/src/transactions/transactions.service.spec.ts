import { ForbiddenException } from '@nestjs/common';
import { of } from 'rxjs';
import { TransactionsService } from './transactions.service';

describe('TransactionsService', () => {
  const authClient = {
    send: jest.fn().mockReturnValue(
      of({ active: true, merchantId: 'MID-FELEXEI-1' }),
    ),
  };
  const jiopayClient = {
    send: jest.fn().mockReturnValue(
      of({
        items: [
          {
            merchantId: 'MID-FELEXEI-1',
            orderId: 'ORDER-1',
            transactionId: 'FEL202612060000000001',
            felexeiTransactionId: 'FEL202612060000000001',
            jioTxnId: 'JIOPAYTXN1',
            merchantRefNo: 'FEL202612060000000001',
            amount: 1,
            currency: '356',
            status: 'SUCCESS',
            createdAt: '2026-12-06T10:00:00.000Z',
            updatedAt: '2026-12-06T10:05:00.000Z',
          },
        ],
        page: 1,
        limit: 20,
        total: 1,
      }),
    ),
  };

  const merchantClient = {
    send: jest.fn((pattern: string) => {
      if (pattern === 'merchant.get_partner_id_by_merchant_id') {
        return of({ partnerId: 'PARTNER-1' });
      }
      if (pattern === 'merchant.get_merchant_ids_for_partner') {
        return of({ ids: ['MID-FELEXEI-1', 'MID-FELEXEI-2'] });
      }
      return of({});
    }),
  };

  const service = new TransactionsService(
    jiopayClient as never,
    authClient as never,
    merchantClient as never,
  );

  it('lists transactions for the authenticated Felexei merchantId', async () => {
    const result = await service.list(
      {
        felexeiTransactionId: 'FEL202612060000000001',
        fromDate: '2026-12-01',
        toDate: '2026-12-06',
      },
      'Bearer test-token',
    );

    expect(result.success).toBe(true);
    expect(result.data.total).toBe(1);
    expect(result.data.items[0].merchantId).toBe('MID-FELEXEI-1');
    expect(jiopayClient.send).toHaveBeenCalledWith(
      'vendor.list_transactions',
      expect.objectContaining({
        merchantId: 'MID-FELEXEI-1',
        merchantIds: ['MID-FELEXEI-1'],
        felexeiTransactionId: 'FEL202612060000000001',
      }),
    );
  });

  it('lists partner merchants when partnerId matches the caller', async () => {
    await service.list({ partnerId: 'PARTNER-1' }, 'Bearer test-token');

    expect(jiopayClient.send).toHaveBeenCalledWith(
      'vendor.list_transactions',
      expect.objectContaining({
        merchantIds: ['MID-FELEXEI-1', 'MID-FELEXEI-2'],
      }),
    );
  });

  it('rejects a merchantId that does not match the token', async () => {
    await expect(
      service.list({ merchantId: 'OTHER-MID' }, 'Bearer test-token'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
