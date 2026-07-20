import { Test, TestingModule } from '@nestjs/testing';
import { AuthServiceController } from './auth-service.controller';
import { AuthServiceService } from './auth-service.service';

describe('AuthServiceController', () => {
  let authServiceController: AuthServiceController;
  const authServiceServiceMock = {
    issueToken: jest.fn().mockResolvedValue({
      accessToken: 'token',
      tokenType: 'Bearer',
      expiresIn: 600,
      refreshToken: 'refresh',
      refreshExpiresIn: 86400,
    }),
    introspect: jest.fn().mockResolvedValue({ active: true, merchantId: 'FEL123' }),
  };

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AuthServiceController],
      providers: [
        { provide: AuthServiceService, useValue: authServiceServiceMock },
      ],
    }).compile();

    authServiceController = app.get<AuthServiceController>(
      AuthServiceController,
    );
  });

  it('issues a token via the service', async () => {
    const result = await authServiceController.issueToken({
      merchantId: 'FEL123',
      accessKey: 'key',
    });
    expect(authServiceServiceMock.issueToken).toHaveBeenCalled();
    expect(result.accessToken).toBe('token');
  });

  it('introspects a token via the service', async () => {
    const result = await authServiceController.introspect({ token: 'token' });
    expect(authServiceServiceMock.introspect).toHaveBeenCalledWith('token');
    expect(result.active).toBe(true);
  });
});
