import { Test, TestingModule } from '@nestjs/testing';
import { INestMicroservice } from '@nestjs/common';
import { ClientProxy, ClientsModule, Transport } from '@nestjs/microservices';
import { JioPaymentServiceModule } from './../src/jio-payment-service.module';
import { firstValueFrom } from 'rxjs';

describe('JioPaymentServiceController (e2e)', () => {
  let app: INestMicroservice;
  let client: ClientProxy;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        JioPaymentServiceModule,
        ClientsModule.register([
          {
            name: 'JIOPAY_SERVICE',
            transport: Transport.TCP,
            options: {
              host: '127.0.0.1',
              port: 3012,
            },
          },
        ]),
      ],
    }).compile();

    app = moduleFixture.createNestMicroservice({
      transport: Transport.TCP,
      options: {
        host: '127.0.0.1',
        port: 3012,
      },
    });
    await app.listen();

    client = app.get<ClientProxy>('JIOPAY_SERVICE');
    await client.connect();
  });

  afterEach(async () => {
    await client.close();
    await app.close();
  });

  it('jio-payment.getHello', async () => {
    const result = await firstValueFrom(
      client.send<string>({ cmd: 'jio-payment.getHello' }, {}),
    );
    expect(result).toBe('Hello World!');
  });
});
