import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  MerchantCreateRequestDto,
  MerchantGetVendorMappingsRequestDto,
  MerchantSetVendorCredentialRequestDto,
  MerchantUpdateVendorPriorityRequestDto,
} from '@felexei/lib-contracts';
import { Public } from '@felexei/lib-auth';
import { IsString, MaxLength } from 'class-validator';
import { MerchantOnboardingService } from './merchant-onboarding.service';

class BlockMerchantRequestDto {
  @IsString()
  @MaxLength(64)
  merchantId!: string;
}

/**
 * All routes here are onboarding/admin operations that happen before a
 * merchant has an access token, so they stay @Public() under the global
 * CombinedAuthGuard (matches pre-existing behavior; this controller predates
 * auth being wired in).
 */
@Controller('merchant-onboarding')
export class MerchantOnboardingController {
  constructor(
    private readonly merchantOnboardingService: MerchantOnboardingService,
  ) {}

  @Public()
  @Post('create')
  createMerchant(@Body() body: MerchantCreateRequestDto) {
    return this.merchantOnboardingService.createMerchant(body);
  }

  @Public()
  @Get('partners/:partnerId/merchants')
  getMerchantsByPartner(@Param('partnerId') partnerId: string) {
    return this.merchantOnboardingService.getMerchantsByPartner(partnerId);
  }

  @Public()
  @Post('vendor-credentials')
  setVendorCredentials(@Body() body: MerchantSetVendorCredentialRequestDto) {
    return this.merchantOnboardingService.setVendorCredentials(body);
  }

  @Public()
  @Post('vendor-priority')
  updateVendorPriority(@Body() body: MerchantUpdateVendorPriorityRequestDto) {
    return this.merchantOnboardingService.updateVendorPriority(body);
  }

  @Public()
  @Post('vendor-mappings')
  getVendorMappings(@Body() body: MerchantGetVendorMappingsRequestDto) {
    return this.merchantOnboardingService.getVendorMappings(body);
  }

  @Public()
  @Post('block')
  blockMerchant(@Body() body: BlockMerchantRequestDto) {
    return this.merchantOnboardingService.setBlocked(body.merchantId, true);
  }

  @Public()
  @Post('unblock')
  unblockMerchant(@Body() body: BlockMerchantRequestDto) {
    return this.merchantOnboardingService.setBlocked(body.merchantId, false);
  }

  @Public()
  @Post('blocked-status')
  getBlockedStatus(@Body() body: BlockMerchantRequestDto) {
    return this.merchantOnboardingService.getBlockedStatus(body.merchantId);
  }
}
