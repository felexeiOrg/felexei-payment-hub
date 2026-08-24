import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      exception instanceof HttpException
        ? exception.getResponse()
        : this.extractNonHttpPayload(exception);

    const payload =
      typeof exceptionResponse === 'string'
        ? { statusCode: status, message: exceptionResponse }
        : {
            statusCode: status,
            ...(exceptionResponse as Record<string, unknown>),
          };

    // Always log the raw exception shape so Postman/curl 500s are diagnosable.
    this.logger.error(
      `[raw exception] ${request.method} ${request.originalUrl} type=${exception instanceof Error ? exception.name : typeof exception} value=${this.safeJson(exception)}`,
    );

    const isValidation =
      status === HttpStatus.BAD_REQUEST &&
      (this.hasValidationMessages(payload) ||
        String(payload.message ?? '')
          .toLowerCase()
          .includes('validation'));

    if (isValidation) {
      this.logger.warn(
        `[DTO/Validation rejected] ${request.method} ${request.originalUrl} body=${this.safeJson(request.body)} details=${this.safeJson(payload)}`,
      );
    } else if (
      status === HttpStatus.UNAUTHORIZED ||
      status === HttpStatus.FORBIDDEN
    ) {
      this.logger.warn(
        `[Auth rejected] ${request.method} ${request.originalUrl} status=${status} details=${this.safeJson(payload)} auth=${request.headers.authorization ? 'present' : 'missing'}`,
      );
    } else {
      this.logger.error(
        `[Exception] ${request.method} ${request.originalUrl} status=${status} details=${this.safeJson(payload)}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(status).json(payload);
  }

  private extractNonHttpPayload(exception: unknown): Record<string, unknown> {
    if (exception && typeof exception === 'object') {
      const record = exception as Record<string, unknown>;
      if (typeof record.message === 'string' || Array.isArray(record.message)) {
        return {
          message: record.message,
          error: 'Internal Server Error',
          vendorResponse: record.vendorResponse,
          status: record.status,
        };
      }
      if (record.error && typeof record.error === 'object') {
        return {
          message: 'Upstream service error',
          error: 'Internal Server Error',
          vendorResponse: record.error,
        };
      }
    }
    if (exception instanceof Error) {
      return {
        message: exception.message || 'Internal server error',
        error: 'Internal Server Error',
      };
    }
    return { message: 'Internal server error', error: 'Internal Server Error' };
  }

  private hasValidationMessages(payload: Record<string, unknown>): boolean {
    const message = payload.message;
    if (Array.isArray(message)) {
      return true;
    }
    return payload.error === 'Bad Request';
  }

  private safeJson(value: unknown): string {
    try {
      const text = JSON.stringify(value);
      if (!text) {
        return String(value);
      }
      return text.length > 2000 ? `${text.slice(0, 2000)}…` : text;
    } catch {
      return '[unserializable]';
    }
  }
}
