import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotImplementedException,
  UnauthorizedException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import {
  AuthIntrospectResponseDto,
  MerchantGetVendorCredentialRequestDto,
  MerchantResolveVendorResponseDto,
  VendorKey,
} from '@felexei/lib-contracts';
import { AUTH_SERVICE_CLIENT } from '@felexei/lib-auth';
import { toHttpException } from '../common/rpc-to-http';

const MERCHANT_SERVICE_CLIENT = 'MERCHANT_SERVICE_CLIENT';

@Injectable()
export class RefundMngService {
  constructor(
    @Inject('JIOPAY_CLIENT') private readonly jiopayClient: ClientProxy,
    @Inject(AUTH_SERVICE_CLIENT) private readonly authClient: ClientProxy,
    @Inject(MERCHANT_SERVICE_CLIENT)
    private readonly merchantClient: ClientProxy,
  ) {}

  async initiate(body: any, authHeader?: string) {
    const merchantId = await this.authenticate(body, authHeader);

    const felexeiTransactionId = String(
      body?.felexeiTransactionId ?? body?.txnId ?? '',
    ).trim();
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
        `Vendor ${vendorKey} is not yet supported by Felexei refund`,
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

    const payload = {
      felexeiTransactionId,
      amount: body?.amount,
      productCode: body.productCode ?? 'UPI_QR',
      merchantId,
      merchantID: vendorCredentials.vendorMerchantId,
      vendorMerchantId: vendorCredentials.vendorMerchantId,
      vendorAccessKey: vendorCredentials.vendorAccessKey,
    };

    return await firstValueFrom(
      this.jiopayClient.send<Record<string, unknown>>(
        'vendor.initiate_refund',
        payload,
      ),
    ).catch((error) =>
      toHttpException(error, 'Refund failed', {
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
}
