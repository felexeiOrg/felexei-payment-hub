import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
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

/** Hub HTTP request for JioPay Initiate Sale (hosted or direct checkout). */
export class PaymentInitiateSaleRequestDto {
  @IsOptional()
  @IsString()
  merchantId?: string;

  @IsString()
  orderId!: string;

  @IsNumber()
  amount!: number;

  @IsOptional()
  @IsString()
  productCode?: string;

  @IsOptional()
  @IsString()
  currencyCode?: string;

  /** `0` = Hosted Checkout, `1` = Direct (Merchant Checkout). Default `1`. */
  @IsOptional()
  @IsString()
  payType?: string;

  @IsOptional()
  @IsString()
  customerEmailID?: string;

  @IsOptional()
  @IsString()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  transactionType?: string;

  @IsString()
  returnURL!: string;

  @IsOptional()
  @IsString()
  paymentMode?: string;

  @IsOptional()
  @IsString()
  cardNo?: string;

  @IsOptional()
  @IsString()
  cardExpiry?: string;

  @IsOptional()
  @IsString()
  nameOnCard?: string;

  @IsOptional()
  @IsString()
  cvv?: string;

  @IsOptional()
  @IsString()
  customerUPIAlias?: string;

  @IsOptional()
  @IsString()
  customerMobileNo?: string;

  @IsOptional()
  @IsString()
  customerMobile?: string;

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsOptional()
  @IsString()
  customerID?: string;

  @IsOptional()
  @IsString()
  aggregatorID?: string;

  @IsOptional()
  @IsString()
  paymentOptionCodes?: string;

  @IsOptional()
  @IsString()
  txnDate?: string;
}

export class VendorInitiateSaleRequestDto {
  merchantId!: string;
  orderId!: string;
  amount!: number;
  vendorMerchantId?: string;
  vendorAccessKey?: string;
  felexeiTransactionId?: string;
  currencyCode?: string;
  payType?: string;
  customerEmailID?: string;
  customerEmail?: string;
  transactionType?: string;
  returnURL!: string;
  paymentMode?: string;
  cardNo?: string;
  cardExpiry?: string;
  nameOnCard?: string;
  cvv?: string;
  customerUPIAlias?: string;
  customerMobileNo?: string;
  customerMobile?: string;
  customerName?: string;
  customerID?: string;
  aggregatorID?: string;
  paymentOptionCodes?: string;
  txnDate?: string;
}

export class PaymentInitiateSaleResponseDataDto {
  felexeiTransactionId!: string;
  merchantOrderId!: string;
  merchantTxnNo!: string;
  payType!: string;
  /** Full Step 2 URL (`<JioPay redirectURI>?tranCtx=<tranCtx>`). Already includes tranCtx. */
  redirectURI?: string;
  tranCtx?: string;
  showOTPCapturePage?: string;
  generateOTPURI?: string;
  verifyOTPURI?: string;
  authorizeURI?: string;
  amount!: number;
  currencyCode!: string;
  paymentMode?: string;
  createdAt!: string;
}

export class PaymentInitiateSaleResponseDto {
  success!: boolean;
  status!: string;
  code!: string;
  message!: string;
  data!: PaymentInitiateSaleResponseDataDto;
}

/** Query/body filters for GET|POST /v1/api/transactions */
export class TransactionListRequestDto {
  @IsOptional()
  @IsString()
  merchantId?: string;

  /** When set, list all Felexei merchants under this partner (must match the caller's partner). */
  @IsOptional()
  @IsString()
  partnerId?: string;

  /** Filled by the gateway for partner-scoped queries. */
  @IsOptional()
  merchantIds?: string[];

  @IsOptional()
  @IsString()
  felexeiTransactionId?: string;

  /** JioPay txnID or internal transactionId / merchantRefNo */
  @IsOptional()
  @IsString()
  transactionId?: string;

  /** Inclusive start (`YYYY-MM-DD` or ISO datetime) */
  @IsOptional()
  @IsString()
  fromDate?: string;

  /** Inclusive end (`YYYY-MM-DD` or ISO datetime) */
  @IsOptional()
  @IsString()
  toDate?: string;

  /** Single calendar day (`YYYY-MM-DD`); ignored if fromDate/toDate are set */
  @IsOptional()
  @IsString()
  date?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class TransactionListItemDto {
  merchantId!: string;
  orderId!: string;
  transactionId!: string;
  felexeiTransactionId!: string;
  jioTxnId?: string;
  merchantRefNo!: string;
  amount!: number;
  currency!: string;
  status!: string;
  tranCtx?: string;
  createdAt!: string;
  updatedAt!: string;
}

export class TransactionListResponseDto {
  success!: boolean;
  status!: string;
  code!: string;
  message!: string;
  data!: {
    items: TransactionListItemDto[];
    page: number;
    limit: number;
    total: number;
  };
}
