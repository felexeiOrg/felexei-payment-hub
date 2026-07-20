import { Test, TestingModule } from '@nestjs/testing';
import { FelexeiMerchantOnboardingController } from './felexei-merchant-onboarding.controller';
import { FelexeiMerchantOnboardingService } from './felexei-merchant-onboarding.service';
import { VendorKey } from '@felexei/lib-contracts';

describe('FelexeiMerchantOnboardingController', () => {
  let controller: FelexeiMerchantOnboardingController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [FelexeiMerchantOnboardingController],
      providers: [
        {
          provide: FelexeiMerchantOnboardingService,
          useValue: {
            createMerchant: jest.fn().mockResolvedValue({
              merchantId: 'FELTEST',
              accessKey: 'key',
              vendorKey: VendorKey.JIOPAY,
            }),
            setVendorCredentials: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    controller = app.get(FelexeiMerchantOnboardingController);
  });

  it('ONBOARD_MERCHNAT proxies createMerchant', async () => {
    await expect(
      controller.createMerchant({ merchantName: 'Test' }),
    ).resolves.toMatchObject({ merchantId: 'FELTEST' });
  });
});
