import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotImplementedException,
  UnauthorizedException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { randomInt } from 'crypto';
import { firstValueFrom } from 'rxjs';
import {
  AuthIntrospectResponseDto,
  MerchantGetVendorCredentialRequestDto,
  MerchantResolveVendorResponseDto,
  PaymentGenerateQrResponseDto,
  VendorKey,
} from '@felexei/lib-contracts';
import { AUTH_SERVICE_CLIENT } from '@felexei/lib-auth';
import { VendorAdapterFactory } from '@felexei/lib-vendor-sdk';
import { toHttpException } from '../common/rpc-to-http';

const MERCHANT_SERVICE_CLIENT = 'MERCHANT_SERVICE_CLIENT';

@Injectable()
export class GenerateQrService {
  constructor(
    @Inject('JIOPAY_CLIENT') private readonly jiopayClient: ClientProxy,
    @Inject(AUTH_SERVICE_CLIENT) private readonly authClient: ClientProxy,
    @Inject(MERCHANT_SERVICE_CLIENT)
    private readonly merchantClient: ClientProxy,
  ) {}

  async generateQr(
    body: any,
    authHeader?: string,
  ): Promise<PaymentGenerateQrResponseDto> {
    const merchantId = await this.authenticate(body, authHeader);

    const vendorMapping = await firstValueFrom(
      this.merchantClient.send<MerchantResolveVendorResponseDto>(
        'merchant.resolve_vendor',
        {
          merchantId,
          productCode: body.productCode ?? 'UPI_QR',
        },
      ),
    );

    const vendorKey = vendorMapping?.vendorKey ?? VendorKey.JIOPAY;
    if (vendorKey !== VendorKey.JIOPAY) {
      throw new NotImplementedException(
        `Vendor ${vendorKey} is not yet supported by Felexei generate-qr`,
      );
    }

    const felexeiTransactionId = this.generateFelexeiTransactionId();
    const credentialRequest: MerchantGetVendorCredentialRequestDto = {
      merchantId,
      vendorKey,
    };
    const vendorCredentials = await firstValueFrom(
      this.merchantClient.send<{
        vendorMerchantId?: string;
        vendorAccessKey?: string;
        saltKey?: string;
        encryptDecryptKey?: string;
        userId?: string;
      }>('merchant.get_vendor_credentials', credentialRequest),
    );
    const hasBasicCredentials =
      !!vendorCredentials?.vendorMerchantId &&
      !!vendorCredentials?.vendorAccessKey;
    if (!hasBasicCredentials) {
      throw new UnauthorizedException(
        `Missing vendor credentials for ${vendorKey}`,
      );
    }

    const payload = {
      ...body,
      merchantId,
      felexeiTransactionId,
      vendorMerchantId: vendorCredentials.vendorMerchantId,
      vendorAccessKey: vendorCredentials.vendorAccessKey,
      saltKey: vendorCredentials.saltKey,
      encryptDecryptKey: vendorCredentials.encryptDecryptKey,
    };

    const adapter = VendorAdapterFactory.getAdapter(vendorKey);
    let vendorResponse: Record<string, unknown>;
    try {
      vendorResponse = await firstValueFrom(
        this.jiopayClient.send<Record<string, unknown>>(
          'vendor.generate_qr',
          payload,
        ),
      );
    } catch (error) {
      toHttpException(error, 'QR generation failed', {
        data: {
          felexeiTransactionId,
          merchantOrderId: String(body?.orderId ?? ''),
        },
      });
    }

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

    return {
      success: true,
      status: 'INITIATED',
      code: '00',
      message: 'QR generated successfully',
      data: {
        gatewayTransactionId: felexeiTransactionId,
        merchantOrderId: String(payload.orderId ?? ''),
        felexeiTransactionId,
        vendor: normalized.vendorKey,
        amount: Number(payload.amount),
        currency: String(payload.currency ?? ''),
        paymentMode: String(payload.paymode ?? 'UPI'),
        qrString: String(normalized.qrData ?? ''),
        expiresIn: 300,
        createdAt: new Date().toISOString(),
      },
    };
  }

  async statusCheck(body: any, authHeader?: string) {
    const merchantId = await this.authenticate(body, authHeader);

    const felexeiTransactionId = String(body?.felexeiTransactionId ?? '').trim();
    if (!felexeiTransactionId) {
      throw new BadRequestException('felexeiTransactionId is required');
    }

    const vendorMapping = await firstValueFrom(
      this.merchantClient.send<MerchantResolveVendorResponseDto>(
        'merchant.resolve_vendor',
        {
          merchantId,
          productCode: body.productCode ?? 'UPI_QR',
        },
      ),
    );

    const vendorKey = vendorMapping?.vendorKey ?? VendorKey.JIOPAY;
    if (vendorKey !== VendorKey.JIOPAY) {
      throw new NotImplementedException(
        `Vendor ${vendorKey} is not yet supported by Felexei status-check`,
      );
    }

    const credentialRequest: MerchantGetVendorCredentialRequestDto = {
      merchantId,
      vendorKey,
    };
    const vendorCredentials = await firstValueFrom(
      this.merchantClient.send<{
        vendorMerchantId?: string;
        vendorAccessKey?: string;
        saltKey?: string;
        encryptDecryptKey?: string;
        userId?: string;
      }>('merchant.get_vendor_credentials', credentialRequest),
    );
    if (
      !vendorCredentials?.vendorMerchantId ||
      !vendorCredentials?.vendorAccessKey
    ) {
      throw new UnauthorizedException(
        `Missing vendor credentials for ${vendorKey}`,
      );
    }

    // Merchant only sends felexeiTransactionId; JioPay refs resolved in jio-payment-service.
    const payload = {
      felexeiTransactionId,
      productCode: body.productCode ?? 'UPI_QR',
      merchantId,
      merchantID: vendorCredentials.vendorMerchantId,
      vendorMerchantId: vendorCredentials.vendorMerchantId,
      vendorAccessKey: vendorCredentials.vendorAccessKey,
    };

    return await firstValueFrom(
      this.jiopayClient.send<Record<string, unknown>>(
        'vendor.status_check',
        payload,
      ),
    ).catch((error) =>
      toHttpException(error, 'Status check failed', {
        data: { felexeiTransactionId },
      }),
    );
  }

  private async authenticate(body: any, authHeader?: string): Promise<string> {
    const token = this.extractToken(authHeader);
    if (!token) {
      throw new UnauthorizedException('Missing access token');
    }

    const tokenResponse = await firstValueFrom(
      this.authClient.send<AuthIntrospectResponseDto>('auth.introspect', {
        token,
      }),
    );

    if (!tokenResponse?.active || !tokenResponse?.merchantId) {
      throw new UnauthorizedException('Invalid access token');
    }

    const merchantId = tokenResponse.merchantId;

    const payloadMerchantId =
      body?.merchantId ?? body?.merchant_id ?? body?.merchantID;
    if (
      payloadMerchantId !== undefined &&
      payloadMerchantId !== null &&
      String(payloadMerchantId).trim() !== '' &&
      String(payloadMerchantId).trim() !== String(merchantId).trim()
    ) {
      throw new ForbiddenException(
        'merchantID in payload does not match authenticated merchant',
      );
    }

    return merchantId;
  }

  private extractToken(authHeader?: string): string | undefined {
    if (!authHeader) {
      return undefined;
    }
    return Array.isArray(authHeader)
      ? authHeader[0]?.replace('Bearer ', '')
      : authHeader.replace('Bearer ', '');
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
