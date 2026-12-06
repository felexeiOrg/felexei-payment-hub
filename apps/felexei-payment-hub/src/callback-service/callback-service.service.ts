import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { Request } from 'express';
import { randomUUID } from 'crypto';
import { firstValueFrom } from 'rxjs';
import {
  CALLBACK_SIGNATURE_HEADER,
  verifyJiopaySecureHash,
  verifySignature,
} from '@felexei/lib-callback';
import { mapJiopayPaymentStatus, VendorKey } from '@felexei/lib-contracts';
import { AuditService } from '@felexei/lib-audit';
import { postMerchantCallbackWithRetry } from './merchant-callback-retry';

@Injectable()
export class CallbackServiceService {
  private readonly logger = new Logger(CallbackServiceService.name);

  constructor(
    @Inject('JIOPAY_CLIENT') private readonly jiopayClient: ClientProxy,
    @Inject('MERCHANT_SERVICE_CLIENT')
    private readonly merchantClient: ClientProxy,
    private readonly auditService: AuditService,
  ) {}

  async handleJiopayCallback(
    request: Request,
    body: Record<string, unknown>,
  ) {
    const vendorKey = VendorKey.JIOPAY;
    const rawBody = (request as { rawBody?: string }).rawBody;
    if (!rawBody) {
      throw new BadRequestException(
        'Missing raw body for signature verification',
      );
    }

    const isValid = await this.verifyIncomingJiopayCallback(request, body, rawBody);
    if (!isValid) {
      this.logger.warn('[callback] invalid jiopay signature');
      throw new UnauthorizedException('Invalid signature');
    }

    const idempotencyKey =
      (request.headers['x-idempotency-key'] as string | undefined) ||
      (body?.txnID as string | undefined) ||
      (body?.merchantTxnNo as string | undefined) ||
      randomUUID();

    this.logger.log(
      `[callback] incoming vendor=${vendorKey} idempotency=${idempotencyKey}`,
    );

    const vendorResponse = await firstValueFrom(
      this.jiopayClient.send('vendor.save_callback', {
        idempotencyKey,
        payload: body,
      }),
    );

    this.auditService.emit('vendor.callback.received', {
      vendorKey,
      idempotencyKey,
      merchantId: this.extractMerchantId(body),
    });

    await this.forwardToMerchant(vendorKey, body, idempotencyKey);

    return vendorResponse ?? { status: 'accepted' };
  }

  private async forwardToMerchant(
    vendorKey: VendorKey,
    payload: Record<string, unknown>,
    idempotencyKey: string,
  ): Promise<void> {
    const vendorMerchantId = this.extractMerchantId(payload);
    if (!vendorMerchantId) {
      this.logger.warn(
        `[callback] merchant callback skipped vendor=${vendorKey} reason=missing_merchant_id`,
      );
      return;
    }

    let felexeiMid: string;
    if (vendorMerchantId.toUpperCase().startsWith('FEL')) {
      felexeiMid = vendorMerchantId;
    } else {
      try {
        const res = await firstValueFrom(
          this.merchantClient.send<{ felexeiMid?: string | null }>(
            'merchant.get_felexei_mid_by_vendor_merchant_id',
            { vendorKey, vendorMerchantId },
          ),
        );
        felexeiMid = (res?.felexeiMid ?? vendorMerchantId).trim();
      } catch (error) {
        this.logger.error(
          `[callback] vendor->internal mapping failed vendor=${vendorKey} vendorMerchantId=${vendorMerchantId} error=${this.summarizeError(error)}`,
        );
        return;
      }
    }

    let callbackUrl: string | undefined;
    try {
      const response = await firstValueFrom(
        this.merchantClient.send<{ urls: string[] }>('merchant.get_callbacks', {
          merchantId: felexeiMid,
        }),
      );
      callbackUrl = response?.urls?.[0];
    } catch (error) {
      this.logger.error(
        `[callback] merchant callback lookup failed felexeiMid=${felexeiMid} error=${this.summarizeError(error)}`,
      );
      return;
    }

    if (!callbackUrl) {
      this.logger.warn(
        `[callback] merchant callback skipped felexeiMid=${felexeiMid} reason=no_callback_url`,
      );
      return;
    }

    const dispatchBody = {
      vendorKey,
      merchantId: felexeiMid,
      vendorMerchantId,
      idempotencyKey,
      receivedAt: new Date().toISOString(),
      data: this.mapJiopayPayload(payload),
      vendorPayload: payload,
    };

    try {
      const response = await postMerchantCallbackWithRetry(
        callbackUrl,
        dispatchBody,
      );
      this.logger.log(
        `[callback] merchant callback sent felexeiMid=${felexeiMid} status=${response.status}`,
      );
      await firstValueFrom(
        this.merchantClient.send('merchant.log_event', {
          merchantId: felexeiMid,
          eventType: 'merchant.callback.sent',
          source: 'felexei-payment-hub',
          status: String(response.status),
          vendorKey,
          payload: dispatchBody,
        }),
      ).catch(() => undefined);
    } catch (error) {
      this.logger.error(
        `[callback] merchant callback failed felexeiMid=${felexeiMid} error=${this.summarizeError(error)}`,
      );
    }
  }

  private mapJiopayPayload(payload: Record<string, unknown>) {
    const statusCode = this.getString(payload, 'responseCode');
    const status = mapJiopayPaymentStatus(statusCode);
    return {
      event:
        status === 'SUCCESS'
          ? 'payment.success'
          : status === 'FAILED'
            ? 'payment.failed'
            : 'payment.pending',
      status,
      statusCode: statusCode ?? 'UNKNOWN',
      message: this.getString(payload, 'respDescription') ?? status,
      vendorTxnId: this.getString(payload, 'txnID'),
      orderId: this.getString(payload, 'merchantTxnNo'),
      merchantId: this.getString(payload, 'merchantId'),
      amount: this.getNumber(payload, 'amount'),
      currency: this.getString(payload, 'currency') ?? 'INR',
      paymentType: this.getString(payload, 'paymentMode'),
      paymentInstrument: this.getString(payload, 'paymentInstId'),
      cardNetwork: this.getString(payload, 'cardNetwork'),
      timestamp: this.getString(payload, 'paymentDateTime'),
      customerEmail: this.getString(payload, 'customerEmailID'),
    };
  }

  private async verifyIncomingJiopayCallback(
    request: Request,
    body: Record<string, unknown>,
    rawBody: string,
  ): Promise<boolean> {
    const signature =
      this.getHeaderValue(request, CALLBACK_SIGNATURE_HEADER) ??
      this.getHeaderValue(request, 'x-signature') ??
      '';
    const headerSecret = process.env.JIOPAY_CALLBACK_SECRET?.trim();
    if (signature && headerSecret && verifySignature(rawBody, headerSecret, signature)) {
      return true;
    }

    const receivedHash = String(body.secureHash ?? '').trim();
    if (!receivedHash) {
      return false;
    }

    const secrets = [
      process.env.JIOPAY_CALLBACK_SECRET,
      process.env.JIOPAY_SECRET_KEY,
    ]
      .map((value) => value?.trim())
      .filter((value): value is string => Boolean(value));

    const vendorSecret = await this.lookupVendorAccessKey(body);
    if (vendorSecret) {
      secrets.push(vendorSecret);
    }

    return secrets.some((secret) => verifyJiopaySecureHash(body, secret));
  }

  private async lookupVendorAccessKey(
    payload: Record<string, unknown>,
  ): Promise<string | undefined> {
    const vendorMerchantId = this.extractMerchantId(payload);
    if (!vendorMerchantId) {
      return undefined;
    }
    try {
      let felexeiMid = vendorMerchantId;
      if (!vendorMerchantId.toUpperCase().startsWith('FEL')) {
        const mapped = await firstValueFrom(
          this.merchantClient.send<{ felexeiMid?: string | null }>(
            'merchant.get_felexei_mid_by_vendor_merchant_id',
            { vendorKey: VendorKey.JIOPAY, vendorMerchantId },
          ),
        );
        felexeiMid = (mapped?.felexeiMid ?? vendorMerchantId).trim();
      }
      const creds = await firstValueFrom(
        this.merchantClient.send<{ vendorAccessKey?: string }>(
          'merchant.get_vendor_credentials',
          { merchantId: felexeiMid, vendorKey: VendorKey.JIOPAY },
        ),
      );
      return creds?.vendorAccessKey?.trim() || undefined;
    } catch {
      return undefined;
    }
  }

  private extractMerchantId(
    payload: Record<string, unknown>,
  ): string | undefined {
    const merchantId =
      (payload.merchantId as string | number | undefined) ??
      (payload.merchant_id as string | number | undefined) ??
      (payload.merchantID as string | number | undefined);
    if (merchantId === undefined || merchantId === null) {
      return undefined;
    }
    const normalized = String(merchantId);
    return normalized.length > 0 ? normalized : undefined;
  }

  private getHeaderValue(request: Request, header: string): string | undefined {
    const value = request.headers[header];
    if (Array.isArray(value)) {
      return value[0];
    }
    return typeof value === 'string' ? value : undefined;
  }

  private getString(
    payload: Record<string, unknown>,
    key: string,
  ): string | undefined {
    const value = payload?.[key];
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'number') {
      return value.toString();
    }
    return undefined;
  }

  private getNumber(
    payload: Record<string, unknown>,
    key: string,
  ): number | undefined {
    const value = payload?.[key];
    if (typeof value === 'number') {
      return value;
    }
    if (typeof value === 'string') {
      const parsed = Number(value);
      return Number.isNaN(parsed) ? undefined : parsed;
    }
    return undefined;
  }

  private summarizeError(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    if (typeof error === 'string') {
      return error;
    }
    try {
      return JSON.stringify(error);
    } catch {
      return 'Unknown error';
    }
  }
}
