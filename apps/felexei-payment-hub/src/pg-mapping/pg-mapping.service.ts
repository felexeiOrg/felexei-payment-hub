import { Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import {
  MerchantCreateVendorMappingRequestDto,
  MerchantSetVendorCredentialRequestDto,
  MerchantUpdateVendorPriorityRequestDto,
} from '@felexei/lib-contracts';

@Injectable()
export class PgMappingService {
  constructor(
    @Inject('MERCHANT_ONBOARDING_CLIENT')
    private readonly client: ClientProxy,
  ) {}

  createMapping(body: MerchantCreateVendorMappingRequestDto) {
    return firstValueFrom(
      this.client.send('merchant.create_vendor_mapping', body),
    );
  }

  assignVendor(body: MerchantSetVendorCredentialRequestDto) {
    return firstValueFrom(
      this.client.send('merchant.set_vendor_credentials', body),
    );
  }

  updatePriority(body: MerchantUpdateVendorPriorityRequestDto) {
    return firstValueFrom(
      this.client.send('merchant.update_vendor_priority', body),
    );
  }
}
