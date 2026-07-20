import { Test, TestingModule } from '@nestjs/testing';
import { INestMicroservice } from '@nestjs/common';
import { ClientProxy, ClientsModule, Transport } from '@nestjs/microservices';
import { AuthServiceModule } from './../src/auth-service.module';
import { firstValueFrom } from 'rxjs';

describe('AuthServiceController (e2e)', () => {
  let app: INestMicroservice;
  let client: ClientProxy;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        AuthServiceModule,
        ClientsModule.register([
          {
            name: 'AUTH_SERVICE',
            transport: Transport.TCP,
            options: {
              host: '127.0.0.1',
              port: 3010,
            },
          },
        ]),
      ],
    }).compile();

    app = moduleFixture.createNestMicroservice({
      transport: Transport.TCP,
      options: {
        host: '127.0.0.1',
        port: 3010,
      },
    });
    await app.listen();

    client = app.get<ClientProxy>('AUTH_SERVICE');
    await client.connect();
  });

  afterEach(async () => {
    await client.close();
    await app.close();
  });

  it('auth.getHello', async () => {
    const result = await firstValueFrom(
      client.send<string>({ cmd: 'auth.getHello' }, {}),
    );
    expect(result).toBe('Hello World!');
  });
});
