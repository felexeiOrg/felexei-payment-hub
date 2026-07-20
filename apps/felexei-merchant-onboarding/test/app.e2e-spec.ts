import { Test, TestingModule } from '@nestjs/testing';
import { INestMicroservice } from '@nestjs/common';
import { ClientProxy, ClientsModule, Transport } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { getRepositoryToken } from '@nestjs/typeorm';
import { FelexeiMerchantOnboardingController } from './../src/felexei-merchant-onboarding.controller';
import { FelexeiMerchantOnboardingService } from './../src/felexei-merchant-onboarding.service';
import { Merchant } from './../src/entities/merchant.entity';
import { MerchantCredential } from './../src/entities/merchant-credential.entity';
import { MerchantCallbackUrl } from './../src/entities/merchant-callback-url.entity';
import { MerchantVendorMapping } from './../src/entities/merchant-vendor-mapping.entity';
import { MerchantVendorCredential } from './../src/entities/merchant-vendor-credential.entity';
import { MerchantEventLog } from './../src/entities/merchant-event-log.entity';
import { AuditService } from '@felexei/lib-audit';

describe('FelexeiMerchantOnboardingController (e2e)', () => {
  let app: INestMicroservice;
  let client: ClientProxy;

  beforeEach(async () => {
    process.env.ENCRYPTION_KEY = 'test-encryption-key-for-e2e';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ClientsModule.register([
          {
            name: 'MERCHANT_CLIENT',
            transport: Transport.TCP,
            options: { host: '127.0.0.1', port: 3001 },
          },
        ]),
      ],
      controllers: [FelexeiMerchantOnboardingController],
      providers: [
        FelexeiMerchantOnboardingService,
        AuditService,
        { provide: getRepositoryToken(Merchant), useValue: {} },
        { provide: getRepositoryToken(MerchantCredential), useValue: {} },
        { provide: getRepositoryToken(MerchantCallbackUrl), useValue: {} },
        { provide: getRepositoryToken(MerchantVendorMapping), useValue: {} },
        { provide: getRepositoryToken(MerchantVendorCredential), useValue: {} },
        { provide: getRepositoryToken(MerchantEventLog), useValue: {} },
      ],
    }).compile();

    app = moduleFixture.createNestMicroservice({
      transport: Transport.TCP,
      options: { host: '127.0.0.1', port: 3001 },
    });
    await app.listen();
    client = app.get('MERCHANT_CLIENT');
    await client.connect();
  });

  afterEach(async () => {
    await client.close();
    await app.close();
  });

  it('exposes ONBOARD_MERCHNAT pattern', () => {
    expect(typeof FelexeiMerchantOnboardingController.prototype.createMerchant).toBe(
      'function',
    );
  });
});
