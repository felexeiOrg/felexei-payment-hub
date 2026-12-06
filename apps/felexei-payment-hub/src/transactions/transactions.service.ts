import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import {
  AuthIntrospectResponseDto,
  TransactionListRequestDto,
  TransactionListResponseDto,
} from '@felexei/lib-contracts';
import { AUTH_SERVICE_CLIENT } from '@felexei/lib-auth';
import { toHttpException } from '../common/rpc-to-http';

const MERCHANT_SERVICE_CLIENT = 'MERCHANT_SERVICE_CLIENT';

@Injectable()
export class TransactionsService {
  constructor(
    @Inject('JIOPAY_CLIENT') private readonly jiopayClient: ClientProxy,
    @Inject(AUTH_SERVICE_CLIENT) private readonly authClient: ClientProxy,
    @Inject(MERCHANT_SERVICE_CLIENT)
    private readonly merchantClient: ClientProxy,
  ) {}

  async list(
    query: TransactionListRequestDto,
    authHeader?: string,
  ): Promise<TransactionListResponseDto> {
    const scope = await this.resolveScope(query, authHeader);

    let data: TransactionListResponseDto['data'];
    try {
      data = await firstValueFrom(
        this.jiopayClient.send<TransactionListResponseDto['data']>(
          'vendor.list_transactions',
          {
            ...query,
            merchantId: scope.merchantId,
            merchantIds: scope.merchantIds,
          },
        ),
      );
    } catch (error) {
      toHttpException(error, 'Failed to list transactions');
    }

    return {
      success: true,
      status: 'SUCCESS',
      code: '00',
      message: 'Transactions fetched successfully',
      data,
    };
  }

  private async resolveScope(
    query: TransactionListRequestDto,
    authHeader?: string,
  ): Promise<{ merchantId: string; merchantIds: string[] }> {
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

    const callerMerchantId = tokenResponse.merchantId.trim();
    const requestedMerchantId = String(query.merchantId ?? '').trim();
    const requestedPartnerId = String(query.partnerId ?? '').trim();

    if (requestedPartnerId) {
      const partnerRes = await firstValueFrom(
        this.merchantClient.send<{ partnerId?: string | null }>(
          'merchant.get_partner_id_by_merchant_id',
          { merchantId: callerMerchantId },
        ),
      );
      const callerPartnerId = String(partnerRes?.partnerId ?? '').trim();
      if (!callerPartnerId || callerPartnerId !== requestedPartnerId) {
        throw new ForbiddenException(
          'partnerId does not match the authenticated Felexei merchant',
        );
      }
      const idsRes = await firstValueFrom(
        this.merchantClient.send<{ ids?: string[] }>(
          'merchant.get_merchant_ids_for_partner',
          { partnerId: requestedPartnerId },
        ),
      );
      const partnerMerchantIds = (idsRes?.ids ?? [])
        .map((id) => String(id).trim())
        .filter(Boolean);
      if (
        requestedMerchantId &&
        !partnerMerchantIds.includes(requestedMerchantId)
      ) {
        throw new ForbiddenException(
          'merchantId is not under the requested partner',
        );
      }
      return {
        merchantId: requestedMerchantId || callerMerchantId,
        merchantIds: requestedMerchantId
          ? [requestedMerchantId]
          : partnerMerchantIds,
      };
    }

    if (requestedMerchantId && requestedMerchantId !== callerMerchantId) {
      throw new ForbiddenException(
        'merchantId does not match authenticated Felexei merchant',
      );
    }

    return {
      merchantId: callerMerchantId,
      merchantIds: [callerMerchantId],
    };
  }

  private extractToken(authHeader?: string): string | undefined {
    if (!authHeader) {
      return undefined;
    }
    return Array.isArray(authHeader)
      ? authHeader[0]?.replace(/^Bearer\s+/i, '')
      : authHeader.replace(/^Bearer\s+/i, '');
  }
}
