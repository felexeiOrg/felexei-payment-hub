import axios, { AxiosResponse } from 'axios';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shouldRetryStatus(status: number): boolean {
  return status >= 500 || status === 408 || status === 429;
}

export async function postMerchantCallbackWithRetry(
  url: string,
  body: unknown,
  options?: { timeoutMs?: number; attempts?: number; retryDelayMs?: number },
): Promise<AxiosResponse> {
  const timeoutMs = options?.timeoutMs ?? Number(process.env.MERCHANT_CALLBACK_TIMEOUT_MS ?? 5000);
  const attempts = Math.max(
    1,
    options?.attempts ?? Number(process.env.MERCHANT_CALLBACK_RETRIES ?? 3),
  );
  const retryDelayMs =
    options?.retryDelayMs ?? Number(process.env.MERCHANT_CALLBACK_RETRY_MS ?? 500);

  let lastError: unknown;
  let lastResponse: AxiosResponse | undefined;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await axios.post(url, body, {
        headers: { 'Content-Type': 'application/json' },
        timeout: timeoutMs,
        validateStatus: () => true,
      });
      lastResponse = response;
      if (response.status >= 200 && response.status < 300) {
        return response;
      }
      if (!shouldRetryStatus(response.status) || attempt === attempts) {
        return response;
      }
    } catch (error) {
      lastError = error;
      if (attempt === attempts) {
        throw error;
      }
    }
    await sleep(retryDelayMs * attempt);
  }

  if (lastResponse) {
    return lastResponse;
  }
  throw lastError ?? new Error('Merchant callback failed');
}
