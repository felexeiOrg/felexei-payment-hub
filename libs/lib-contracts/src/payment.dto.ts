import { IsNumber, IsOptional, IsString } from 'class-validator';
import { VendorKey } from './vendor.enum';

export class PaymentGenerateQrRequestDto {
  @IsString()
  merchantId!: string;

  @IsString()
  orderId!: string;

  @IsNumber()
  amount!: number;

  @IsString()
  currency!: string;

  @IsOptional()
  @IsString()
  productCode?: string;

  @IsOptional()
  @IsString()
  paymode?: string;

  @IsOptional()
  @IsString()
  payOpt?: string;

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsOptional()
  @IsString()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  customerMobile?: string;

  @IsOptional()
  @IsString()
  vpa?: string;

  @IsOptional()
  @IsString()
  aggregatorID?: string;

  @IsOptional()
  @IsString()
  customerID?: string;

  @IsOptional()
  @IsString()
  taxableValue?: string;

  @IsOptional()
  @IsString()
  gstIn?: string;

  @IsOptional()
  @IsString()
  gst?: string;

  @IsOptional()
  @IsString()
  cgst?: string;

  @IsOptional()
  @IsString()
  sgst?: string;

  @IsOptional()
  @IsString()
  igst?: string;

  @IsOptional()
  @IsString()
  cess?: string;

  @IsOptional()
  @IsString()
  gstIncentive?: string;

  @IsOptional()
  @IsString()
  gstPercentage?: string;

  @IsOptional()
  @IsString()
  invoiceDate?: string;

  @IsOptional()
  @IsString()
  posTillNo?: string;

  @IsOptional()
  @IsString()
  terminalId?: string;

  @IsOptional()
  @IsString()
  accountNo?: string;

  @IsOptional()
  @IsString()
  accountIFSC?: string;

  @IsOptional()
  @IsString()
  udfFields?: string;
}

export class PaymentGenerateQrResponseDataDto {
  gatewayTransactionId!: string;
  merchantOrderId!: string;
  felexeiTransactionId!: string;
  vendor!: VendorKey;
  amount!: number;
  currency!: string;
  paymentMode!: string;
  qrString!: string;
  expiresIn!: number;
  createdAt!: string;
}

export class PaymentGenerateQrResponseDto {
  success!: boolean;
  status!: string;
  code!: string;
  message!: string;
  data!: PaymentGenerateQrResponseDataDto;
}

export class GenerateQRResponseDto {
  qrString!: string;
}

export class VendorGenerateQrRequestDto {
  merchantId!: string;
  orderId!: string;
  amount!: number;
  currency!: string;
  vendorMerchantId?: string;
  vendorAccessKey?: string;
  saltKey?: string;
  encryptDecryptKey?: string;
  userId?: string;
  felexeiTransactionId?: string;
  paymode?: string;
  payOpt?: string;
  customerName?: string;
  customerEmail?: string;
  customerMobile?: string;
  vpa?: string;
  aggregatorID?: string;
  customerID?: string;
  taxableValue?: string;
  gstIn?: string;
  gst?: string;
  cgst?: string;
  sgst?: string;
  igst?: string;
  cess?: string;
  gstIncentive?: string;
  gstPercentage?: string;
  invoiceDate?: string;
  posTillNo?: string;
  terminalId?: string;
  accountNo?: string;
  accountIFSC?: string;
  udfFields?: string;
  metadata?: Record<string, unknown>;
}

export class VendorGenerateQrResponseDto {
  transactionId!: string;
  vendorKey!: VendorKey;
  qrData!: string;
  raw?: Record<string, unknown>;
  felexeiTransactionId?: string;
  externalClientId?: string;
}
