import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  AuthIssueTokenRequestDto,
  MerchantCreateRequestDto,
  MerchantCreateVendorMappingRequestDto,
  MerchantResolveVendorRequestDto,
  MerchantSetVendorCredentialRequestDto,
  MerchantUpdateVendorPriorityRequestDto,
  MerchantGetVendorCredentialRequestDto,
  MerchantGetVendorMappingsRequestDto,
  MerchantLogEventRequestDto,
  VendorKey,
} from '@felexei/lib-contracts';
import { FelexeiMerchantOnboardingService } from './felexei-merchant-onboarding.service';

@Controller()
export class FelexeiMerchantOnboardingController {
  constructor(
    private readonly felexeiMerchantOnboardingService: FelexeiMerchantOnboardingService,
  ) {}

  @MessagePattern('ONBOARD_MERCHNAT')
  createMerchant(
    @Payload() body: MerchantCreateRequestDto & Record<string, unknown>,
  ) {
    return this.felexeiMerchantOnboardingService.createMerchant(body);
  }

  @MessagePattern('merchant.resolve_vendor')
  async resolveVendor(
    @Payload() body: MerchantResolveVendorRequestDto & Record<string, unknown>,
  ) {
    return await this.felexeiMerchantOnboardingService.resolveVendor(body);
  }

  @MessagePattern('merchant.validate_access')
  async validateAccess(@Payload() body: AuthIssueTokenRequestDto) {
    const valid =
      await this.felexeiMerchantOnboardingService.validateAccessKey(
        body.merchantId,
        body.accessKey,
      );
    return { valid };
  }

  @MessagePattern('merchant.get_callbacks')
  async getCallbacks(@Payload() body: { merchantId: string }) {
    const urls = await this.felexeiMerchantOnboardingService.getCallbackUrls(
      body.merchantId,
    );
    return { urls };
  }

  @MessagePattern('merchant.get_felexei_mid_by_vendor_merchant_id')
  async getFelexeiMidByVendorMerchantId(
    @Payload() body: { vendorKey: VendorKey; vendorMerchantId: string },
  ) {
    const felexeiMid =
      await this.felexeiMerchantOnboardingService.getFelexeiMidByVendorMerchantId(
        body.vendorKey,
        body.vendorMerchantId,
      );
    return { felexeiMid };
  }

  @MessagePattern('merchant.get_merchant_ids_for_filter')
  async getMerchantIdsForFilter(@Payload() body: { felexeiMid: string }) {
    const ids =
      await this.felexeiMerchantOnboardingService.getMerchantIdsForFilter(
        body.felexeiMid,
      );
    return { ids };
  }

  @MessagePattern('merchant.get_partner_id_by_merchant_id')
  async getPartnerIdByMerchantId(@Payload() body: { merchantId: string }) {
    const partnerId =
      await this.felexeiMerchantOnboardingService.getPartnerIdByMerchantId(
        body.merchantId,
      );
    return { partnerId };
  }

  @MessagePattern('merchant.get_merchants_by_partner')
  async getMerchantsByPartner(@Payload() body: { partnerId: string }) {
    const merchants =
      await this.felexeiMerchantOnboardingService.getMerchantsByPartner(
        body.partnerId,
      );
    return { merchants };
  }

  @MessagePattern('merchant.get_merchant_ids_for_partner')
  async getMerchantIdsForPartner(@Payload() body: { partnerId: string }) {
    const ids =
      await this.felexeiMerchantOnboardingService.getMerchantIdsForPartner(
        body.partnerId,
      );
    return { ids };
  }

  @MessagePattern('merchant.set_vendor_credentials')
  async setVendorCredentials(
    @Payload() body: MerchantSetVendorCredentialRequestDto,
  ) {
    const vendorKey = body.vendorKey ?? VendorKey.GENCASH;
    await this.felexeiMerchantOnboardingService.setVendorCredentials({
      merchantId: body.merchantId,
      productCode: body.productCode,
      vendorKey,
      vendorMerchantId: body.vendorMerchantId,
      vendorAccessKey: body.vendorAccessKey,
      saltKey: body.saltKey,
      encryptDecryptKey: body.encryptDecryptKey,
      userId: body.userId,
    });
    return { status: 'saved' };
  }

  @MessagePattern('merchant.update_vendor_priority')
  async updateVendorPriority(
    @Payload() body: MerchantUpdateVendorPriorityRequestDto,
  ) {
    await this.felexeiMerchantOnboardingService.updateVendorPriority(body);
    return { status: 'updated' };
  }

  @MessagePattern('merchant.create_vendor_mapping')
  async createVendorMapping(
    @Payload() body: MerchantCreateVendorMappingRequestDto,
  ) {
    await this.felexeiMerchantOnboardingService.createVendorMapping(body);
    return { status: 'created' };
  }

  @MessagePattern('merchant.get_vendor_credentials')
  async getVendorCredentials(
    @Payload() body: MerchantGetVendorCredentialRequestDto,
  ) {
    const data =
      await this.felexeiMerchantOnboardingService.getVendorCredentials(body);
    return {
      merchantId: body.merchantId,
      vendorKey: body.vendorKey,
      ...data,
    };
  }

  @MessagePattern('merchant.get_vendor_mappings')
  async getVendorMappings(
    @Payload() body: MerchantGetVendorMappingsRequestDto,
  ) {
    return this.felexeiMerchantOnboardingService.getVendorMappings(body);
  }

  @MessagePattern('merchant.log_event')
  async logEvent(@Payload() body: MerchantLogEventRequestDto) {
    await this.felexeiMerchantOnboardingService.logEvent(body);
    return { status: 'logged' };
  }

  @MessagePattern('merchant.get_blocked_status')
  async getBlockedStatus(@Payload() body: { merchantId: string }) {
    const blocked =
      await this.felexeiMerchantOnboardingService.getBlockedStatus(
        body.merchantId,
      );
    return { blocked };
  }

  @MessagePattern('merchant.set_blocked')
  async setBlocked(
    @Payload() body: { merchantId: string; isBlocked: boolean },
  ) {
    await this.felexeiMerchantOnboardingService.setBlocked(
      body.merchantId,
      body.isBlocked,
    );
    return { status: 'updated' };
  }
}
