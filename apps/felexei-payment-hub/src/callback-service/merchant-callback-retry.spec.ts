import axios from 'axios';
import { postMerchantCallbackWithRetry } from './merchant-callback-retry';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('postMerchantCallbackWithRetry', () => {
  beforeEach(() => {
    mockedAxios.post.mockReset();
  });

  it('retries on 500 then succeeds', async () => {
    mockedAxios.post
      .mockResolvedValueOnce({ status: 500, data: 'down' } as never)
      .mockResolvedValueOnce({ status: 200, data: 'ok' } as never);

    const response = await postMerchantCallbackWithRetry(
      'https://merchant.example/cb',
      { ping: true },
      { attempts: 3, retryDelayMs: 1, timeoutMs: 1000 },
    );

    expect(response.status).toBe(200);
    expect(mockedAxios.post).toHaveBeenCalledTimes(2);
  });

  it('does not retry 400', async () => {
    mockedAxios.post.mockResolvedValueOnce({ status: 400, data: 'bad' } as never);

    const response = await postMerchantCallbackWithRetry(
      'https://merchant.example/cb',
      { ping: true },
      { attempts: 3, retryDelayMs: 1 },
    );

    expect(response.status).toBe(400);
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
  });
});
