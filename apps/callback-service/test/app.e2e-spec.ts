import { Test, TestingModule } from '@nestjs/testing';
import { INestMicroservice } from '@nestjs/common';
import { ClientProxy, ClientsModule, Transport } from '@nestjs/microservices';
import { CallbackServiceModule } from './../src/callback-service.module';
import { firstValueFrom } from 'rxjs';

describe('CallbackServiceController (e2e)', () => {
  let app: INestMicroservice;
  let client: ClientProxy;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        CallbackServiceModule,
        ClientsModule.register([
          {
            name: 'CALLBACK_SERVICE',
            transport: Transport.TCP,
            options: {
              host: '127.0.0.1',
              port: 3013,
            },
          },
        ]),
      ],
    }).compile();

    app = moduleFixture.createNestMicroservice({
      transport: Transport.TCP,
      options: {
        host: '127.0.0.1',
        port: 3013,
      },
    });
    await app.listen();

    client = app.get<ClientProxy>('CALLBACK_SERVICE');
    await client.connect();
  });

  afterEach(async () => {
    await client.close();
    await app.close();
  });

  it('callback.getHello', async () => {
    const result = await firstValueFrom(
      client.send<string>({ cmd: 'callback.getHello' }, {}),
    );
    expect(result).toBe('Hello World!');
  });
});
