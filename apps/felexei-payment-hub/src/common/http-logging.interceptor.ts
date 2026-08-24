import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const started = Date.now();
    const { method, originalUrl } = req;
    const bodyPreview = this.safeJson(req.body);

    this.logger.log(
      `→ ${method} ${originalUrl} body=${bodyPreview} auth=${req.headers.authorization ? 'Bearer ***' : 'none'}`,
    );

    return next.handle().pipe(
      tap({
        next: (data) => {
          this.logger.log(
            `← ${method} ${originalUrl} ${res.statusCode} ${Date.now() - started}ms response=${this.safeJson(data)}`,
          );
        },
        error: (err: unknown) => {
          const status =
            typeof err === 'object' &&
            err !== null &&
            'status' in err &&
            typeof (err as { status?: unknown }).status === 'number'
              ? (err as { status: number }).status
              : res.statusCode;
          this.logger.warn(
            `← ${method} ${originalUrl} ${status} ${Date.now() - started}ms error=${this.safeJson(err)}`,
          );
        },
      }),
    );
  }

  private safeJson(value: unknown): string {
    try {
      const text = JSON.stringify(value, this.redactReplacer);
      if (!text) {
        return String(value);
      }
      return text.length > 2000 ? `${text.slice(0, 2000)}…` : text;
    } catch {
      return '[unserializable]';
    }
  }

  private redactReplacer(_key: string, value: unknown): unknown {
    if (
      typeof value === 'object' &&
      value !== null &&
      'vendorAccessKey' in value
    ) {
      return { ...(value as Record<string, unknown>), vendorAccessKey: '***' };
    }
    if (
      typeof value === 'object' &&
      value !== null &&
      'accessKey' in value
    ) {
      return { ...(value as Record<string, unknown>), accessKey: '***' };
    }
    return value;
  }
}
