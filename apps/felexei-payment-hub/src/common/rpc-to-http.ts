import {
  BadGatewayException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

/**
 * Nest TCP microservice errors often arrive as plain objects (RpcException
 * payload), not HttpException — which becomes a useless "Internal server error".
 * Merchant-facing responses must not include vendor request/response bodies.
 */
export function toHttpException(
  error: unknown,
  fallbackMessage: string,
  extras?: Record<string, unknown>,
): never {
  if (error instanceof HttpException) {
    throw error;
  }

  const payload = unwrapError(error);
  const message =
    pickMessage(payload) ??
    (error instanceof Error ? error.message : undefined) ??
    fallbackMessage;

  throw new BadGatewayException({
    success: false,
    status: 'FAILED',
    code: '91',
    statusCode: HttpStatus.BAD_GATEWAY,
    message,
    ...(extras ?? {}),
  });
}

function unwrapError(error: unknown): unknown {
  if (!error || typeof error !== 'object') {
    return error;
  }
  const record = error as Record<string, unknown>;
  if (record.error && typeof record.error === 'object') {
    return record.error;
  }
  if (record.message && typeof record.message === 'object') {
    return record.message;
  }
  return error;
}

function pickMessage(payload: unknown): string | undefined {
  if (!payload) {
    return undefined;
  }
  if (typeof payload === 'string') {
    return payload;
  }
  if (typeof payload !== 'object') {
    return undefined;
  }
  const record = payload as Record<string, unknown>;
  if (typeof record.message === 'string' && record.message.trim()) {
    return record.message;
  }
  if (Array.isArray(record.message) && record.message.length > 0) {
    return record.message.map(String).join('; ');
  }
  return undefined;
}
