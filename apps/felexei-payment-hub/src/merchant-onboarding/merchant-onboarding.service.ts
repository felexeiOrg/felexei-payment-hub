import { Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import {
  MerchantCreateRequestDto,
  MerchantGetVendorMappingsRequestDto,
  MerchantSetVendorCredentialRequestDto,
  MerchantUpdateVendorPriorityRequestDto,
} from '@felexei/lib-contracts';

@Injectable()
export class MerchantOnboardingService {
  constructor(
    @Inject('MERCHANT_ONBOARDING_CLIENT')
    private readonly client: ClientProxy,
  ) {}

  async createMerchant(body: MerchantCreateRequestDto) {
    return firstValueFrom(this.client.send('ONBOARD_MERCHNAT', body));
  }

  async setVendorCredentials(body: MerchantSetVendorCredentialRequestDto) {
    return firstValueFrom(
      this.client.send('merchant.set_vendor_credentials', body),
    );
  }

  async updateVendorPriority(body: MerchantUpdateVendorPriorityRequestDto) {
    return firstValueFrom(
      this.client.send('merchant.update_vendor_priority', body),
    );
  }

  async getVendorMappings(body: MerchantGetVendorMappingsRequestDto) {
    return firstValueFrom(
      this.client.send('merchant.get_vendor_mappings', body),
    );
  }

  async getMerchantsByPartner(partnerId: string) {
    return firstValueFrom(
      this.client.send('merchant.get_merchants_by_partner', { partnerId }),
    );
  }

  async setBlocked(merchantId: string, isBlocked: boolean) {
    return firstValueFrom(
      this.client.send('merchant.set_blocked', { merchantId, isBlocked }),
    );
  }

  async getBlockedStatus(merchantId: string) {
    return firstValueFrom(
      this.client.send<{ blocked: boolean }>('merchant.get_blocked_status', {
        merchantId,
      }),
    );
  }
}
