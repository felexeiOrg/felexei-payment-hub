import {
  PaymentGenerateQrRequestDto,
  VendorGenerateQrRequestDto,
  VendorGenerateQrResponseDto,
} from '@felexei/lib-contracts';

export interface VendorAdapter {
  buildGenerateQrRequest(
    request: PaymentGenerateQrRequestDto,
  ): VendorGenerateQrRequestDto;

  normalizeGenerateQrResponse(
    response: Record<string, unknown>,
  ): VendorGenerateQrResponseDto;
}
