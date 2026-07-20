import { Body, Controller, Post } from '@nestjs/common';
import {
  MerchantCreateVendorMappingRequestDto,
  MerchantSetVendorCredentialRequestDto,
  MerchantUpdateVendorPriorityRequestDto,
} from '@felexei/lib-contracts';
import { Public } from '@felexei/lib-auth';
import { PgMappingService } from './pg-mapping.service';

/** Admin-only mapping operations; stays @Public() under the global CombinedAuthGuard (pre-existing behavior). */
@Controller('pg-mapping')
export class PgMappingController {
  constructor(private readonly pgMappingService: PgMappingService) {}

  @Public()
  @Post('create')
  createMapping(@Body() body: MerchantCreateVendorMappingRequestDto) {
    return this.pgMappingService.createMapping(body);
  }

  @Public()
  @Post('assign')
  assignVendor(@Body() body: MerchantSetVendorCredentialRequestDto) {
    return this.pgMappingService.assignVendor(body);
  }

  @Public()
  @Post('priority')
  updatePriority(@Body() body: MerchantUpdateVendorPriorityRequestDto) {
    return this.pgMappingService.updatePriority(body);
  }
}
