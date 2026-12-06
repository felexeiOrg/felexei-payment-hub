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
  PaymentInitiateSaleRequestDto,
  PaymentInitiateSaleResponseDto,
  VendorKey,
} from '@felexei/lib-contracts';
import { AUTH_SERVICE_CLIENT } from '@felexei/lib-auth';
import { toHttpException } from '../common/rpc-to-http';

const MERCHANT_SERVICE_CLIENT = 'MERCHANT_SERVICE_CLIENT';

@Injectable()
export class InitiateSaleService {
  constructor(
    @Inject('JIOPAY_CLIENT') private readonly jiopayClient: ClientProxy,
    @Inject(AUTH_SERVICE_CLIENT) private readonly authClient: ClientProxy,
    @Inject(MERCHANT_SERVICE_CLIENT)
    private readonly merchantClient: ClientProxy,
  ) {}

  async initiateSale(
    body: PaymentInitiateSaleRequestDto,
    authHeader?: string,
  ): Promise<PaymentInitiateSaleResponseDto> {
    const merchantId = await this.authenticate(body, authHeader);

    if (!body?.orderId?.trim()) {
      throw new BadRequestException('orderId is required');
    }
    if (!body?.returnURL?.trim()) {
      throw new BadRequestException('returnURL is required');
    }
    if (body.amount === undefined || body.amount === null) {
      throw new BadRequestException('amount is required');
    }

    const payType = String(body.payType ?? '1').trim() || '1';
    const paymentMode = body.paymentMode?.trim()?.toUpperCase();
    if (payType === '1') {
      if (!paymentMode) {
        throw new BadRequestException(
          'paymentMode is required when payType is 1 (Direct)',
        );
      }
      if (paymentMode === 'CARD') {
        if (
          !body.cardNo?.trim() ||
          !body.cardExpiry?.trim() ||
          !body.nameOnCard?.trim() ||
          !body.cvv?.trim()
        ) {
          throw new BadRequestException(
            'cardNo, cardExpiry, nameOnCard and cvv are required for CARD direct checkout',
          );
        }
      }
      if (paymentMode === 'UPI' && !body.customerUPIAlias?.trim()) {
        throw new BadRequestException(
          'customerUPIAlias is required when paymentMode is UPI',
        );
      }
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
        `Vendor ${vendorKey} is not yet supported by Felexei initiate-sale`,
      );
    }

    const felexeiTransactionId = this.generateSaleTxnId();
    const vendorCredentials = await firstValueFrom(
      this.merchantClient.send<{
        vendorMerchantId?: string;
        vendorAccessKey?: string;
      }>('merchant.get_vendor_credentials', {
        merchantId,
        vendorKey,
      } as MerchantGetVendorCredentialRequestDto),
    );
    if (
      !vendorCredentials?.vendorMerchantId ||
      !vendorCredentials?.vendorAccessKey
    ) {
      throw new UnauthorizedException(
        `Missing vendor credentials for ${vendorKey}`,
      );
    }

    const payload = {
      ...body,
      merchantId,
      payType,
      paymentMode,
      felexeiTransactionId,
      vendorMerchantId: vendorCredentials.vendorMerchantId,
      vendorAccessKey: vendorCredentials.vendorAccessKey,
      customerEmailID: body.customerEmailID ?? body.customerEmail,
      customerMobileNo: body.customerMobileNo ?? body.customerMobile,
    };

    let vendorResponse: Record<string, unknown>;
    try {
      vendorResponse = await firstValueFrom(
        this.jiopayClient.send<Record<string, unknown>>(
          'vendor.initiate_sale',
          payload,
        ),
      );
    } catch (error) {
      toHttpException(error, 'Initiate sale failed', {
        data: {
          felexeiTransactionId,
          merchantOrderId: body.orderId,
        },
      });
    }

    const redirectURI = vendorResponse.redirectURI as string | undefined;
    const showOTP = String(vendorResponse.showOTPCapturePage ?? 'N');
    const status =
      (vendorResponse.status as string | undefined) ?? 'PENDING_CUSTOMER_AUTH';

    return {
      success: true,
      status,
      code: '00',
      message:
        payType === '0'
          ? 'Hosted checkout initiated successfully'
          : showOTP === 'Y'
            ? 'Direct checkout initiated — OTP capture required'
            : 'Direct checkout initiated successfully',
      data: {
        felexeiTransactionId: String(
          vendorResponse.felexeiTransactionId ?? felexeiTransactionId,
        ),
        merchantOrderId: String(body.orderId),
        merchantTxnNo: String(
          vendorResponse.merchantTxnNo ?? felexeiTransactionId,
        ),
        payType,
        redirectURI,
        tranCtx: vendorResponse.tranCtx as string | undefined,
        showOTPCapturePage: vendorResponse.showOTPCapturePage as
          | string
          | undefined,
        generateOTPURI: vendorResponse.generateOTPURI as string | undefined,
        verifyOTPURI: vendorResponse.verifyOTPURI as string | undefined,
        authorizeURI: vendorResponse.authorizeURI as string | undefined,
        amount: Number(body.amount),
        currencyCode: String(body.currencyCode ?? '356'),
        paymentMode,
        createdAt: new Date().toISOString(),
      },
    };
  }

  private async authenticate(
    body: PaymentInitiateSaleRequestDto,
    authHeader?: string,
  ): Promise<string> {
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
    const payloadMerchantId = body?.merchantId;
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
      ? authHeader[0]?.replace(/^Bearer\s+/i, '')
      : authHeader.replace(/^Bearer\s+/i, '');
  }

  /** FEL + YYYYMMDD + 9 digits = 20 chars (JioPay merchantTxnNo limit). */
  private generateSaleTxnId(): string {
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const rand = String(randomInt(0, 1_000_000_000)).padStart(9, '0');
    return `FEL${ymd}${rand}`;
  }
}
