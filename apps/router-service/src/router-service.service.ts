import { Inject, Injectable, Logger } from '@nestjs/common';
import { ClientProxy, RpcException } from '@nestjs/microservices';
import { randomInt } from 'crypto';
import { firstValueFrom } from 'rxjs';
import { AuditService } from '@felexei/lib-audit';
import {
  PaymentGenerateQrRequestDto,
  PaymentGenerateQrResponseDto,
  VendorKey,
} from '@felexei/lib-contracts';
import { VendorAdapterFactory } from '@felexei/lib-vendor-sdk';

const MERCHANT_SERVICE_CLIENT = 'MERCHANT_SERVICE_CLIENT';
const JIOPAY_CLIENT = 'JIOPAY_CLIENT';

/**
 * Minimal viable router-service. Only JioPay is wired up;
 * this app is not used by the live HTTP generate-qr path (that goes directly
 * gateway -> jio-payment-service) but is kept as an alternate/legacy route
 * for `payments.generate_qr`.
 */
@Injectable()
export class RouterServiceService {
  private readonly logger = new Logger(RouterServiceService.name);
  constructor(
    private readonly auditService: AuditService,
    @Inject(MERCHANT_SERVICE_CLIENT)
    private readonly merchantClient: ClientProxy,
    @Inject(JIOPAY_CLIENT)
    private readonly jiopayClient: ClientProxy,
  ) {}

  async generateQr(
    payload: PaymentGenerateQrRequestDto,
  ): Promise<PaymentGenerateQrResponseDto> {
    try {
      const felexeiTransactionId = this.generateFelexeiTransactionId();
      const vendorMapping = await firstValueFrom(
        this.merchantClient.send<{ vendorKey: VendorKey }>(
          'merchant.resolve_vendor',
          {
            merchantId: payload.merchantId,
            productCode: payload.productCode,
          },
        ),
      );

      if (vendorMapping.vendorKey !== VendorKey.JIOPAY) {
        throw new RpcException({
          status: 'error',
          message: `Vendor ${vendorMapping.vendorKey} is not yet supported by Felexei router-service`,
        });
      }

      const adapter = VendorAdapterFactory.getAdapter(vendorMapping.vendorKey);
      const vendorCredentials = await firstValueFrom(
        this.merchantClient.send<{
          vendorMerchantId?: string;
          vendorAccessKey?: string;
          saltKey?: string;
          encryptDecryptKey?: string;
          userId?: string;
        }>('merchant.get_vendor_credentials', {
          merchantId: payload.merchantId,
          vendorKey: vendorMapping.vendorKey,
        }),
      );
      const hasBasicCredentials =
        !!vendorCredentials?.vendorMerchantId &&
        !!vendorCredentials?.vendorAccessKey;
      if (!hasBasicCredentials) {
        throw new RpcException({
          status: 'error',
          message: `Missing vendor credentials for ${vendorMapping.vendorKey}`,
        });
      }

      const vendorRequest = adapter.buildGenerateQrRequest(payload);
      vendorRequest.vendorMerchantId = vendorCredentials?.vendorMerchantId;
      vendorRequest.vendorAccessKey = vendorCredentials?.vendorAccessKey;
      vendorRequest.saltKey = vendorCredentials?.saltKey;
      vendorRequest.encryptDecryptKey = vendorCredentials?.encryptDecryptKey;
      vendorRequest.felexeiTransactionId = felexeiTransactionId;

      const vendorResponse = await firstValueFrom(
        this.jiopayClient.send<Record<string, unknown>>('vendor.generate_qr', {
          ...vendorRequest,
          vendorKey: vendorMapping.vendorKey,
        }),
      );

      const qrString = (vendorResponse as { qrString?: string }).qrString;
      if (qrString) {
        (vendorResponse as { qrData?: string }).qrData = qrString;
        (vendorResponse as { transactionId?: string }).transactionId =
          felexeiTransactionId;
      }

      const normalized = adapter.normalizeGenerateQrResponse(vendorResponse);
      normalized.felexeiTransactionId = felexeiTransactionId;
      if (!normalized.externalClientId) {
        normalized.externalClientId = normalized.transactionId;
      }

      this.auditService.emit('payment.qr_generated', {
        merchantId: payload.merchantId,
        vendorKey: vendorMapping.vendorKey,
        transactionId: normalized.transactionId,
        productCode: payload.productCode,
      });

      return {
        success: true,
        status: 'INITIATED',
        code: '00',
        message: 'QR generated successfully',
        data: {
          gatewayTransactionId: String(normalized.transactionId ?? ''),
          merchantOrderId: String(payload.orderId ?? ''),
          felexeiTransactionId: String(normalized.felexeiTransactionId ?? ''),
          vendor: normalized.vendorKey,
          amount: Number(payload.amount),
          currency: String(payload.currency ?? ''),
          paymentMode: String(payload.paymode ?? 'UPI'),
          qrString: String(normalized.qrData ?? ''),
          expiresIn: 300,
          createdAt: new Date().toISOString(),
        },
      };
    } catch (error: unknown) {
      const message = this.resolveErrorMessage(error);
      this.logger.error(
        `generateQr failed: ${message}`,
        error instanceof Error ? error.stack : JSON.stringify(error),
      );
      throw new RpcException({ status: 'error', message });
    }
  }

  private resolveErrorMessage(error: unknown): string {
    const err = error as {
      code?: string;
      message?: string;
      status?: string;
      response?: { message?: string };
    };

    if (err?.code === 'ECONNREFUSED' || err?.message?.includes('ECONNREFUSED')) {
      return 'Vendor service unavailable';
    }
    if (err?.status === 'error' && err?.message) {
      return err.message;
    }
    if (err?.response?.message) {
      return err.response.message;
    }
    return 'Internal server error';
  }

  private generateFelexeiTransactionId(): string {
    const now = new Date();
    const year = now.getFullYear().toString();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const datePart = `${year}${month}${day}`;
    const randomPart = randomInt(0, 1_000_000_0000)
      .toString()
      .padStart(10, '0');
    return `FEL${datePart}${randomPart}`;
  }
}
