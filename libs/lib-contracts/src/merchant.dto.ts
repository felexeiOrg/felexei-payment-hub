import {
  IsArray,
  IsEmail,
  IsOptional,
  IsString,
  IsUrl,
} from 'class-validator';
import { VendorKey } from './vendor.enum';

export class MerchantCreateRequestDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsArray()
  @IsUrl({}, { each: true })
  callbackUrls?: string[];

  @IsOptional()
  vendorKey?: VendorKey;

  @IsOptional()
  @IsString()
  merchantName?: string;

  @IsOptional()
  @IsString()
  legalEntityType?: string;

  @IsOptional()
  @IsString()
  registrationNumber?: string;

  @IsOptional()
  taxIdentification?: Record<string, string>;

  @IsOptional()
  contactDetails?: {
    email?: string;
    phone?: string;
    address?: Record<string, string>;
  };

  @IsOptional()
  bankAccount?: Record<string, string>;

  @IsOptional()
  callbackConfig?: {
    transactionStatusUrl?: string;
    refundStatusUrl?: string;
  };

  @IsOptional()
  vendorMapping?: Array<{
    productCode: string;
    vendorKey: VendorKey;
    priority?: number;
  }>;

  /** Optional. Partner ID – when provided, merchant is onboarded under that partner. */
  @IsOptional()
  @IsString()
  partnerId?: string;
}

export class MerchantCreateResponseDto {
  merchantId!: string;
  accessKey!: string;
  vendorKey!: VendorKey;
}

export class MerchantResolveVendorRequestDto {
  @IsString()
  merchantId!: string;

  @IsOptional()
  @IsString()
  productCode?: string;
}

export class MerchantResolveVendorResponseDto {
  merchantId!: string;
  vendorKey!: VendorKey;
  productCode?: string;
}

export class MerchantSetVendorCredentialRequestDto {
  @IsString()
  merchantId!: string;

  @IsOptional()
  @IsString()
  productCode?: string;

  @IsString()
  vendorMerchantId!: string;

  @IsString()
  vendorAccessKey!: string;

  @IsOptional()
  @IsString()
  saltKey?: string;

  @IsOptional()
  @IsString()
  encryptDecryptKey?: string;

  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  vendorKey?: VendorKey;
}

export class MerchantUpdateVendorPriorityRequestDto {
  @IsString()
  merchantId!: string;

  @IsString()
  productCode!: string;

  @IsString()
  vendorKey!: VendorKey;

  @IsOptional()
  priority?: number;
}

export class MerchantCreateVendorMappingRequestDto {
  @IsString()
  merchantId!: string;

  @IsString()
  productCode!: string;

  @IsString()
  vendorKey!: VendorKey;

  @IsOptional()
  priority?: number;

  @IsOptional()
  isPrimary?: boolean;
}

export class MerchantGetVendorCredentialRequestDto {
  @IsString()
  merchantId!: string;

  @IsString()
  vendorKey!: VendorKey;
}

export class MerchantGetVendorCredentialResponseDto {
  merchantId!: string;
  vendorKey!: VendorKey;
  vendorMerchantId?: string;
  vendorAccessKey?: string;
  saltKey?: string;
  encryptDecryptKey?: string;
  userId?: string;
}

export class MerchantGetVendorMappingsRequestDto {
  @IsString()
  merchantId!: string;

  @IsOptional()
  @IsString()
  productCode?: string;
}

export class MerchantAssignedVendorDto {
  vendorKey!: VendorKey;
  productCode!: string;
  priority!: number;
  isPrimary!: boolean;
  vendorMerchantId?: string;
  vendorAccessKey?: string;
  saltKey?: string;
  encryptDecryptKey?: string;
  userId?: string;
}

export class MerchantGetVendorMappingsResponseDto {
  merchantId!: string;
  mappings!: MerchantAssignedVendorDto[];
}

export class MerchantLogEventRequestDto {
  @IsOptional()
  @IsString()
  merchantId?: string;

  @IsString()
  eventType!: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  vendorKey?: VendorKey;

  @IsOptional()
  payload?: Record<string, unknown>;
}
