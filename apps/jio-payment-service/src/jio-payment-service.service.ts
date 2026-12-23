import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import axios from 'axios';
import axiosRetry from 'axios-retry';
import { createHmac, randomInt } from 'crypto';
import { Repository } from 'typeorm';
import {
  mapJiopayCommandStatus,
  mapJiopayPaymentStatus,
  TransactionListRequestDto,
  VendorGenerateQrRequestDto,
  VendorInitiateSaleRequestDto,
} from '@felexei/lib-contracts';
import { RpcException } from '@nestjs/microservices';
import { JiopayTransaction } from './entities/jiopay-transaction.entity';
import { JiopayCallback } from './entities/jiopay-callback.entity';
import {
  applyTranCtxToRedirectUri,
  JiopayRedirectError,
} from './jiopay-redirect.util';

@Injectable()
export class JioPaymentServiceService {
  private readonly logger = new Logger(JioPaymentServiceService.name);

  constructor(
    @InjectRepository(JiopayTransaction)
    private readonly transactionRepo: Repository<JiopayTransaction>,
    @InjectRepository(JiopayCallback)
    private readonly callbackRepo: Repository<JiopayCallback>,
    private readonly configService: ConfigService,
  ) {
    axiosRetry(axios, {
      retries: 3,
      retryDelay: axiosRetry.exponentialDelay,
      retryCondition: (error) =>
        axiosRetry.isNetworkOrIdempotentRequestError(error) ||
        error.code === 'ECONNABORTED',
    });
  }

  async generateQr(payload: VendorGenerateQrRequestDto) {
    if (!payload.orderId) {
      throw new RpcException({
        status: 'error',
        message: 'Order ID is required',
      });
    }

    const felexeiTransactionId = (
      payload.felexeiTransactionId ?? payload.orderId
    ).trim();
    const merchantRefNo = felexeiTransactionId;

    const existingOrder = await this.transactionRepo.findOne({
      where: { orderId: payload.orderId },
    });
    if (existingOrder) {
      throw new RpcException({
        status: 'error',
        message: 'Duplicate order ID',
      });
    }
    const existingTxn = await this.transactionRepo.findOne({
      where: { felexeiTransactionId },
    });
    if (existingTxn) {
      throw new RpcException({
        status: 'error',
        message: 'Duplicate felexeiTransactionId',
      });
    }

    try {
      const response = await this.callVendorApi({
        ...payload,
        felexeiTransactionId,
      });

      await this.transactionRepo.save(
        this.transactionRepo.create({
          transactionId: felexeiTransactionId,
          felexeiTransactionId,
          merchantRefNo,
          externalClientId: payload.orderId,
          merchantId: payload.merchantId,
          orderId: payload.orderId,
          amount: payload.amount,
          currency: payload.currency,
          qrData: response.qrString,
          status: 'INITIATED',
        }),
      );

      return {
        qrString: response.qrString,
        felexeiTransactionId,
        merchantRefNo,
        merchantOrderId: payload.orderId,
        status: 'INITIATED',
      };
    } catch (error) {
      const message = this.extractErrorMessage(error, 'QR generation failed');

      await this.transactionRepo.save(
        this.transactionRepo.create({
          transactionId: felexeiTransactionId,
          felexeiTransactionId,
          merchantRefNo,
          externalClientId: payload.orderId,
          merchantId: payload.merchantId,
          orderId: payload.orderId,
          amount: payload.amount,
          currency: payload.currency,
          status: 'FAILED',
        }),
      );

      throw new RpcException({
        status: 'error',
        message,
        felexeiTransactionId,
        merchantOrderId: payload.orderId,
      });
    }
  }

  async statusCheck(body: any) {
    const felexeiTransactionId = String(
      body?.felexeiTransactionId ?? '',
    ).trim();
    if (!felexeiTransactionId) {
      throw new RpcException({
        status: 'error',
        message: 'felexeiTransactionId is required',
      });
    }

    const txn = await this.transactionRepo.findOne({
      where: { felexeiTransactionId },
    });
    if (!txn) {
      throw new RpcException({
        status: 'error',
        message: 'Transaction not found for felexeiTransactionId',
      });
    }

    const apiUrl = this.readEnv('JIOPAY_STATUS_API_URL');
    const baseUrl =
      this.readEnv('JIOPAY_BASE_URL') ?? 'https://uat.jiopay.co.in/tsp/pg/api';
    const merchantId =
      body?.vendorMerchantId?.trim?.() ??
      body?.merchantID?.trim?.() ??
      this.readEnv('JIOPAY_MERCHANT_ID');
    const secretKey =
      body?.vendorAccessKey?.trim?.() ?? this.readEnv('JIOPAY_SECRET_KEY');

    if (!apiUrl && !this.readEnv('JIOPAY_BASE_URL')) {
      return {
        success: true,
        status: txn.status || 'INITIATED',
        code: '00',
        message: 'Status fetched successfully',
        data: {
          felexeiTransactionId: txn.felexeiTransactionId,
          merchantOrderId: txn.orderId,
          amount: Number(txn.amount),
          currency: txn.currency,
          txnStatus: txn.status,
        },
      };
    }

    if (!merchantId || !secretKey) {
      throw new RpcException({
        status: 'error',
        message: 'JioPay merchant credentials missing',
      });
    }

    const resolvedUrl =
      apiUrl ??
      (baseUrl.endsWith('/command') ? baseUrl : `${baseUrl}/command`);
    const trimmedMerchantId = merchantId.trim();
    const trimmedSecretKey = secretKey.trim();
    if (trimmedSecretKey.length < 20) {
      throw new RpcException({
        status: 'error',
        message: `Invalid JioPay secret key length: ${trimmedSecretKey.length}`,
      });
    }

    // Merchant sends only Felexei ID; backend resolves JioPay refs from DB.
    const merchantTxnNo = txn.merchantRefNo;
    const originalTxnNo = (txn.jioTxnId ?? txn.merchantRefNo).trim();
    const amount = Number(txn.amount).toFixed(2);

    const requestBody = {
      merchantID: trimmedMerchantId,
      aggregatorID: body?.aggregatorID?.trim?.(),
      merchantTxnNo,
      originalTxnNo,
      amount,
      transactionType: 'STATUS',
    };

    const { sortedEntries, secureHash } = this.generateSecureHash(
      requestBody,
      trimmedSecretKey,
    );

    let response;
    try {
      const urlEncodedData = new URLSearchParams([
        ...sortedEntries,
        ['secureHash', secureHash],
      ]).toString();
      this.logger.log(
        `JioPay status POST ${resolvedUrl} merchantID=${trimmedMerchantId} merchantTxnNo=${merchantTxnNo} originalTxnNo=${originalTxnNo} felexeiTransactionId=${felexeiTransactionId}`,
      );
      response = await axios.post(resolvedUrl, urlEncodedData, {
        timeout: 60000,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
    } catch (error) {
      if (axios.isAxiosError(error) && error.code === 'ECONNABORTED') {
        throw new RpcException({
          status: 'error',
          message: 'JioPay API timeout - server not responding',
        });
      }
      throw error;
    }

    const data = response.data as {
      responseCode?: string | number;
      respDescription?: string;
      txnStatus?: string;
      txnResponseCode?: string | number;
      txnRespDescription?: string;
      txnID?: string;
      merchantTxnNo?: string;
      amount?: string | number;
      paymentMode?: string;
      paymentDateTime?: string;
      secureHash?: string | null;
    };
    this.logger.log(
      `JioPay status raw response: responseCode=${data?.responseCode ?? '-'} txnStatus=${data?.txnStatus ?? '-'} txnResponseCode=${data?.txnResponseCode ?? '-'} txnID=${data?.txnID ?? '-'} merchantTxnNo=${data?.merchantTxnNo ?? '-'}`,
    );

    this.warnIfStatusHashMismatch(data, trimmedSecretKey);

    const mapped = mapJiopayCommandStatus(data);
    if (!mapped.requestOk) {
      throw new RpcException({
        status: 'error',
        message:
          data?.respDescription ??
          'Unable to fetch transaction status from JioPay',
        felexeiTransactionId: txn.felexeiTransactionId,
      });
    }

    const jioTxnId = String(data?.txnID ?? '').trim();
    if (jioTxnId) {
      const storedJioTxnId = String(txn.jioTxnId ?? '').trim();
      const sentOriginalTxnNo = originalTxnNo;
      if (
        storedJioTxnId &&
        storedJioTxnId !== jioTxnId &&
        sentOriginalTxnNo !== jioTxnId
      ) {
        this.logger.warn(
          `JioPay status txnID=${jioTxnId} did not match stored jioTxnId=${storedJioTxnId} or originalTxnNo=${sentOriginalTxnNo} felexeiTransactionId=${txn.felexeiTransactionId}`,
        );
      }
      if (!storedJioTxnId) {
        txn.jioTxnId = jioTxnId;
      }
    }

    if (mapped.unknownTxnStatus) {
      this.logger.warn(
        `JioPay status unknown txnStatus=${data?.txnStatus ?? '-'} txnResponseCode=${data?.txnResponseCode ?? '-'} felexeiTransactionId=${txn.felexeiTransactionId} — treating as PENDING`,
      );
    }

    if (
      mapped.paymentStatus === 'SUCCESS' ||
      mapped.paymentStatus === 'FAILED'
    ) {
      txn.status = mapped.paymentStatus;
      await this.transactionRepo.save(txn);
    } else if (mapped.paymentStatus === 'PENDING' && txn.jioTxnId) {
      await this.transactionRepo.save(txn);
    }

    const message =
      mapped.paymentStatus === 'SUCCESS'
        ? data?.txnRespDescription ?? 'Transaction successful'
        : data?.txnRespDescription ??
          data?.respDescription ??
          'Status fetched successfully';

    return {
      success: true,
      status: mapped.paymentStatus,
      code: '00',
      message,
      data: {
        felexeiTransactionId: txn.felexeiTransactionId,
        jioTxnId: txn.jioTxnId ?? jioTxnId,
        amount: String(data?.amount ?? amount),
        paymentMode: data?.paymentMode,
        paymentDateTime: data?.paymentDateTime,
      },
    };
  }

  async initiateRefund(body: any) {
    const felexeiTransactionId = String(
      body?.felexeiTransactionId ?? body?.txnId ?? body?.originalTxnNo ?? '',
    ).trim();
    if (!felexeiTransactionId) {
      throw new RpcException({
        status: 'error',
        message: 'felexeiTransactionId is required',
      });
    }

    const txn = await this.transactionRepo.findOne({
      where: { felexeiTransactionId },
    });
    if (!txn) {
      throw new RpcException({
        status: 'error',
        message: 'Transaction not found for felexeiTransactionId',
      });
    }

    const refundApiUrl = this.readEnv('JIOPAY_REFUND_API_URL');
    const statusApiUrl = this.readEnv('JIOPAY_STATUS_API_URL');
    const baseUrl =
      this.readEnv('JIOPAY_BASE_URL') ?? 'https://uat.jiopay.co.in/tsp/pg/api';
    const merchantId =
      body?.vendorMerchantId?.trim?.() ??
      body?.merchantID?.trim?.() ??
      this.readEnv('JIOPAY_MERCHANT_ID');
    const secretKey =
      body?.vendorAccessKey?.trim?.() ?? this.readEnv('JIOPAY_SECRET_KEY');

    const amount =
      body?.amount !== undefined && body?.amount !== null
        ? Number(body.amount).toFixed(2)
        : Number(txn.amount).toFixed(2);
    const originalTxnNo = (txn.jioTxnId ?? txn.merchantRefNo).trim();

    if (!refundApiUrl && !statusApiUrl && !this.readEnv('JIOPAY_BASE_URL')) {
      const refundId = this.generateRefundId();
      return {
        success: true,
        status: 'INITIATED',
        code: '00',
        message: 'Refund initiated successfully',
        data: {
          felexeiTransactionId: txn.felexeiTransactionId,
          merchantOrderId: txn.orderId,
          refundId,
          amount: Number(amount),
        },
      };
    }

    if (!merchantId || !secretKey) {
      throw new RpcException({
        status: 'error',
        message: 'JioPay merchant credentials missing',
      });
    }

    const resolvedUrl =
      refundApiUrl ??
      statusApiUrl ??
      (baseUrl.endsWith('/command') ? baseUrl : `${baseUrl}/command`);
    const trimmedMerchantId = merchantId.trim();
    const trimmedSecretKey = secretKey.trim();
    if (trimmedSecretKey.length < 20) {
      throw new RpcException({
        status: 'error',
        message: `Invalid JioPay secret key length: ${trimmedSecretKey.length}`,
      });
    }

    const refundId = this.generateRefundId();
    const requestBody = {
      merchantID: trimmedMerchantId,
      merchantTxnNo: refundId,
      originalTxnNo,
      amount,
      transactionType: 'REFUND',
      aggregatorID: body?.aggregatorID?.trim?.(),
    };

    const { sortedEntries, secureHash } = this.generateSecureHash(
      requestBody,
      trimmedSecretKey,
    );

    let response;
    try {
      const urlEncodedData = new URLSearchParams([
        ...sortedEntries,
        ['secureHash', secureHash],
      ]).toString();
      this.logger.log(
        `JioPay refund POST ${resolvedUrl} merchantID=${trimmedMerchantId} originalTxnNo=${originalTxnNo} refundId=${refundId} felexeiTransactionId=${felexeiTransactionId}`,
      );
      response = await axios.post(resolvedUrl, urlEncodedData, {
        timeout: 60000,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
    } catch (error) {
      if (axios.isAxiosError(error) && error.code === 'ECONNABORTED') {
        throw new RpcException({
          status: 'error',
          message: 'JioPay API timeout - server not responding',
        });
      }
      throw error;
    }

    this.logger.log(
      `JioPay refund raw response: ${JSON.stringify(response.data)}`,
    );

    return {
      success: true,
      status: 'INITIATED',
      code: '00',
      message: 'Refund initiated successfully',
      data: {
        felexeiTransactionId: txn.felexeiTransactionId,
        merchantOrderId: txn.orderId,
        refundId,
        amount: Number(amount),
      },
    };
  }

  private generateRefundId(): string {
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const rand = String(randomInt(0, 1_000_000_0000)).padStart(10, '0');
    return `REF${ymd}${rand}`;
  }

  /** Empty .env values (e.g. JIOPAY_QR_API_URL=) must be treated as unset. */
  private readEnv(key: string): string | undefined {
    const value = this.configService.get<string>(key);
    if (value == null) {
      return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  private async callVendorApi(
    payload: VendorGenerateQrRequestDto,
  ): Promise<{ qrString: string }> {
    const apiUrl = this.readEnv('JIOPAY_API_URL');
    const qrApiUrl = this.readEnv('JIOPAY_QR_API_URL');
    const baseUrl =
      qrApiUrl ??
      this.readEnv('JIOPAY_BASE_URL') ??
      'https://uat.jiopay.co.in/tsp/pg/api';
    const merchantId =
      payload.vendorMerchantId ??
      payload.merchantId ??
      this.readEnv('JIOPAY_MERCHANT_ID');
    const secretKey =
      payload.vendorAccessKey ?? this.readEnv('JIOPAY_SECRET_KEY');

    if (!apiUrl && !qrApiUrl) {
      this.logger.warn(
        'JIOPAY_QR_API_URL not set – returning mock QR string',
      );
      return {
        qrString: `JIOPAY:${payload.orderId}:${payload.amount}`,
      };
    }

    if (!merchantId || !secretKey) {
      throw new RpcException({
        status: 'error',
        message: 'JioPay merchant credentials missing',
      });
    }

    this.logger.log('=== JIOPAY QR GENERATION START ===');
    const resolvedUrl =
      apiUrl ??
      (baseUrl.endsWith('/generateQR') ? baseUrl : `${baseUrl}/generateQR`);

    if (!/^https?:\/\//i.test(resolvedUrl)) {
      throw new RpcException({
        status: 'error',
        message: `Invalid JioPay QR URL: ${resolvedUrl}`,
      });
    }
    const requestType = this.resolveRequestType(payload.payOpt).trim();
    const amount = Number(payload.amount).toFixed(2).trim();
    const currency = '356';
    const emailID = (payload.customerEmail || 'guest@jiopay.com').trim();
    const merchantRefNo = (
      payload.felexeiTransactionId ?? payload.orderId
    ).trim();
    const trimmedMerchantId = merchantId.trim();
    const trimmedSecretKey = secretKey.trim();

    if (trimmedSecretKey.length < 20) {
      throw new RpcException({
        status: 'error',
        message: `Invalid JioPay secret key length: ${trimmedSecretKey.length}`,
      });
    }

    const body = {
      aggregatorID: payload.aggregatorID?.trim(),
      merchantId: trimmedMerchantId,
      merchantRefNo,
      amount,
      currency,
      emailID,
      mobileNo: payload.customerMobile?.trim(),
      invoiceNo: payload.orderId?.trim(),
      requestType,
      customerID: payload.customerID?.trim(),
      customerName: payload.customerName?.trim(),
      taxableValue: payload.taxableValue?.trim(),
      gstIn: payload.gstIn?.trim(),
      gst: payload.gst?.trim(),
      cgst: payload.cgst?.trim(),
      sgst: payload.sgst?.trim(),
      igst: payload.igst?.trim(),
      cess: payload.cess?.trim(),
      gstIncentive: payload.gstIncentive?.trim(),
      gstPercentage: payload.gstPercentage?.trim(),
      invoiceDate: payload.invoiceDate?.trim(),
      posTillNo: payload.posTillNo?.trim(),
      terminalId: payload.terminalId?.trim(),
      accountNo: payload.accountNo?.trim(),
      accountIFSC: payload.accountIFSC?.trim(),
      udfFields: payload.udfFields?.trim(),
    };

    const { sortedEntries, secureHash } = this.generateSecureHash(
      body,
      trimmedSecretKey,
    );

    let response;
    try {
      const urlEncodedData = new URLSearchParams([
        ...sortedEntries,
        ['secureHash', secureHash],
      ]).toString();
      response = await axios.post(resolvedUrl, urlEncodedData, {
        timeout: 60000,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
    } catch (error) {
      if (axios.isAxiosError(error) && error.code === 'ECONNABORTED') {
        this.logger.error('JioPay API timeout', error.message);
        throw new RpcException({
          status: 'error',
          message: 'JioPay API timeout - server not responding',
        });
      }
      throw error;
    }

    const data = response.data as {
      respHeader?: {
        returnCode?: number;
        desc?: string;
        upiRespDesc?: string;
      };
      respBody?: { upiQR?: string; bharatQR?: string };
    };
    this.logger.log(`JioPay raw response: ${JSON.stringify(response.data)}`);
    if (data?.respHeader?.returnCode !== 200) {
      const vendorMessage =
        data?.respHeader?.upiRespDesc ??
        data?.respHeader?.desc ??
        'QR generation failed';
      this.logger.warn(
        `JioPay QR rejected returnCode=${data?.respHeader?.returnCode} message=${vendorMessage}`,
      );
      throw new RpcException({
        status: 'error',
        message: vendorMessage,
      });
    }

    const qrString =
      requestType === 'BharatQR'
        ? data?.respBody?.bharatQR
        : data?.respBody?.upiQR;

    if (!qrString) {
      const vendorMessage =
        data?.respHeader?.upiRespDesc ??
        data?.respHeader?.desc ??
        `No ${requestType} generated`;
      this.logger.warn(
        `JioPay QR empty string for ${requestType}: ${vendorMessage}`,
      );
      throw new RpcException({
        status: 'error',
        message: vendorMessage,
      });
    }

    return { qrString };
  }

  private generateSecureHash(
    params: Record<string, string | undefined | null>,
    secretKey: string,
  ): {
    sortedEntries: Array<[string, string]>;
    valueString: string;
    secureHash: string;
  } {
    // JioPay docs / JS sample use lexicographic (ASCII) key sort — NOT localeCompare.
    // localeCompare can reorder keys like paymentMode vs payType and break the hash.
    const sortedEntries: Array<[string, string]> = Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([key, value]) => [key, String(value)] as [string, string])
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

    const valueString = sortedEntries.map(([, value]) => value).join('');
    const secureHash = createHmac('sha256', secretKey)
      .update(valueString, 'utf8')
      .digest('hex');

    return { sortedEntries, valueString, secureHash };
  }

  private warnIfStatusHashMismatch(
    data: Record<string, unknown>,
    secretKey: string,
  ) {
    const received = String(data.secureHash ?? '').trim().toLowerCase();
    if (!received) {
      return;
    }
    const fields: Record<string, string | undefined | null> = {};
    for (const [key, value] of Object.entries(data)) {
      if (key === 'secureHash' || value === undefined || value === null) {
        continue;
      }
      fields[key] = String(value);
    }
    const { secureHash: expected } = this.generateSecureHash(fields, secretKey);
    if (received !== expected.toLowerCase()) {
      this.logger.warn(
        `JioPay status secureHash mismatch txnID=${data.txnID ?? '-'} merchantTxnNo=${data.merchantTxnNo ?? '-'} responseCode=${data.responseCode ?? '-'} — not treating as a failed transaction`,
      );
    }
  }

  private resolveRequestType(payOpt?: string): string {
    if (!payOpt) {
      return 'UPIQR';
    }
    const normalized = payOpt.trim().toLowerCase();
    if (normalized === 'bharatqr' || normalized === 'bharat') {
      return 'BharatQR';
    }
    return 'UPIQR';
  }

  private extractErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof RpcException) {
      const payload = error.getError();
      if (typeof payload === 'string' && payload.trim()) {
        return payload;
      }
      if (
        payload &&
        typeof payload === 'object' &&
        typeof (payload as { message?: unknown }).message === 'string'
      ) {
        return (payload as { message: string }).message;
      }
    }
    if (error instanceof Error && error.message.trim()) {
      return error.message;
    }
    return fallback;
  }

  async initiateSale(payload: VendorInitiateSaleRequestDto) {
    const orderId = String(payload.orderId ?? '').trim();
    if (!orderId) {
      throw new RpcException({
        status: 'error',
        message: 'Order ID is required',
      });
    }
    if (!payload.returnURL?.trim()) {
      throw new RpcException({
        status: 'error',
        message: 'returnURL is required',
      });
    }
    if (payload.returnURL.trim().length > 64) {
      throw new RpcException({
        status: 'error',
        message: 'returnURL must be at most 64 characters',
      });
    }
    if (payload.amount === undefined || payload.amount === null) {
      throw new RpcException({
        status: 'error',
        message: 'amount is required',
      });
    }

    const payType = String(payload.payType ?? '1').trim() || '1';
    const paymentMode = payload.paymentMode?.trim()?.toUpperCase();
    const transactionType =
      String(payload.transactionType ?? 'SALE').trim().toUpperCase() || 'SALE';

    if (payType === '1') {
      if (!paymentMode) {
        throw new RpcException({
          status: 'error',
          message: 'paymentMode is required when payType is 1 (Direct)',
        });
      }
      if (paymentMode === 'CARD') {
        if (
          !payload.cardNo?.trim() ||
          !payload.cardExpiry?.trim() ||
          !payload.nameOnCard?.trim() ||
          !payload.cvv?.trim()
        ) {
          throw new RpcException({
            status: 'error',
            message:
              'cardNo, cardExpiry, nameOnCard and cvv are required for CARD direct checkout',
          });
        }
      }
      if (paymentMode === 'UPI' && !payload.customerUPIAlias?.trim()) {
        throw new RpcException({
          status: 'error',
          message: 'customerUPIAlias is required when paymentMode is UPI',
        });
      }
    }

    // merchantTxnNo max 20 on Initiate Sale — FEL + YYYYMMDD + 9 digits = 20.
    const felexeiTransactionId = (
      payload.felexeiTransactionId ?? this.generateSaleTxnId()
    ).trim();
    if (felexeiTransactionId.length > 20) {
      throw new RpcException({
        status: 'error',
        message: 'merchantTxnNo / felexeiTransactionId must be at most 20 characters',
      });
    }

    const existingOrder = await this.transactionRepo.findOne({
      where: { orderId },
    });
    if (existingOrder) {
      throw new RpcException({
        status: 'error',
        message: 'Duplicate order ID',
      });
    }
    const existingTxn = await this.transactionRepo.findOne({
      where: { felexeiTransactionId },
    });
    if (existingTxn) {
      throw new RpcException({
        status: 'error',
        message: 'Duplicate felexeiTransactionId',
      });
    }

    try {
      const vendorResult = await this.callInitiateSaleApi({
        ...payload,
        orderId,
        felexeiTransactionId,
        payType,
        paymentMode,
        transactionType,
      });

      await this.transactionRepo.save(
        this.transactionRepo.create({
          transactionId: felexeiTransactionId,
          felexeiTransactionId,
          merchantRefNo: felexeiTransactionId,
          externalClientId: orderId,
          merchantId: payload.merchantId,
          orderId,
          amount: payload.amount,
          currency: payload.currencyCode ?? '356',
          status: 'PENDING_CUSTOMER_AUTH',
          tranCtx: vendorResult.tranCtx,
          raw: {
            flow: 'initiate_sale',
            payType,
            paymentMode,
            responseCode: vendorResult.responseCode,
            redirectURI: vendorResult.redirectURI,
            tranCtx: vendorResult.tranCtx,
            showOTPCapturePage: vendorResult.showOTPCapturePage,
          },
        }),
      );

      this.logger.log(
        `JioPay initiateSale saved merchantTxnNo=${felexeiTransactionId} responseCode=${vendorResult.responseCode ?? 'R1000'} tranCtx=${vendorResult.tranCtx ?? '-'}`,
      );

      return {
        felexeiTransactionId,
        merchantTxnNo: felexeiTransactionId,
        merchantOrderId: orderId,
        payType,
        paymentMode,
        amount: Number(Number(payload.amount).toFixed(2)),
        currencyCode: String(payload.currencyCode ?? '356'),
        redirectURI: vendorResult.redirectURI,
        tranCtx: vendorResult.tranCtx,
        showOTPCapturePage: vendorResult.showOTPCapturePage,
        generateOTPURI: vendorResult.generateOTPURI,
        verifyOTPURI: vendorResult.verifyOTPURI,
        authorizeURI: vendorResult.authorizeURI,
        status: 'PENDING_CUSTOMER_AUTH',
      };
    } catch (error) {
      const message = this.extractErrorMessage(
        error,
        'Initiate sale failed',
      );
      await this.transactionRepo.save(
        this.transactionRepo.create({
          transactionId: felexeiTransactionId,
          felexeiTransactionId,
          merchantRefNo: felexeiTransactionId,
          externalClientId: orderId,
          merchantId: payload.merchantId,
          orderId,
          amount: payload.amount,
          currency: payload.currencyCode ?? '356',
          status: 'FAILED',
          raw: { flow: 'initiate_sale', payType, paymentMode },
        }),
      );
      throw new RpcException({
        status: 'error',
        message,
        felexeiTransactionId,
        merchantOrderId: orderId,
      });
    }
  }

  private async callInitiateSaleApi(
    payload: VendorInitiateSaleRequestDto & {
      felexeiTransactionId: string;
      payType: string;
      paymentMode?: string;
      transactionType: string;
    },
  ): Promise<{
    responseCode?: string;
    redirectURI?: string;
    tranCtx?: string;
    showOTPCapturePage?: string;
    generateOTPURI?: string;
    verifyOTPURI?: string;
    authorizeURI?: string;
  }> {
    const apiUrl = this.readEnv('JIOPAY_INITIATE_SALE_URL');
    const baseUrl =
      this.readEnv('JIOPAY_BASE_URL') ?? 'https://uat.jiopay.co.in/tsp/pg/api';
    const merchantId =
      payload.vendorMerchantId ??
      this.readEnv('JIOPAY_MERCHANT_ID');
    const secretKey =
      payload.vendorAccessKey ?? this.readEnv('JIOPAY_SECRET_KEY');

    if (!apiUrl && !this.readEnv('JIOPAY_BASE_URL')) {
      this.logger.warn(
        'JIOPAY_INITIATE_SALE_URL / JIOPAY_BASE_URL not set – returning mock initiate sale',
      );
      const mock = applyTranCtxToRedirectUri({
        responseCode: 'R1000',
        merchantTxnNo: payload.felexeiTransactionId,
        redirectURI: `https://example.local/mock-checkout?txn=${payload.felexeiTransactionId}`,
        tranCtx: `MOCK-${payload.felexeiTransactionId}`,
        showOTPCapturePage: 'N',
      });
      return mock;
    }

    if (!merchantId || !secretKey) {
      throw new RpcException({
        status: 'error',
        message: 'JioPay merchant credentials missing',
      });
    }

    const trimmedSecretKey = secretKey.trim();
    if (trimmedSecretKey.length < 20) {
      throw new RpcException({
        status: 'error',
        message: `Invalid JioPay secret key length: ${trimmedSecretKey.length}`,
      });
    }

    const resolvedUrl =
      apiUrl ??
      (baseUrl.includes('/v2/initiateSale')
        ? baseUrl
        : `${baseUrl.replace(/\/$/, '')}/v2/initiateSale`);

    if (!/^https?:\/\//i.test(resolvedUrl)) {
      throw new RpcException({
        status: 'error',
        message: `Invalid JioPay Initiate Sale URL: ${resolvedUrl}`,
      });
    }

    const txnDate =
      payload.txnDate?.trim() || this.formatTxnDate(new Date());
    const body: Record<string, string | undefined | null> = {
      merchantId: merchantId.trim(),
      merchantTxnNo: payload.felexeiTransactionId,
      amount: Number(payload.amount).toFixed(2),
      currencyCode: (payload.currencyCode ?? '356').trim() || '356',
      payType: payload.payType,
      customerEmailID: (
        payload.customerEmailID ||
        payload.customerEmail ||
        'guest@jiopay.com'
      ).trim(),
      transactionType: payload.transactionType,
      returnURL: payload.returnURL.trim(),
      txnDate,
      aggregatorID: payload.aggregatorID?.trim(),
      paymentMode: payload.paymentMode?.trim(),
      paymentOptionCodes: payload.paymentOptionCodes?.trim(),
      customerUPIAlias: payload.customerUPIAlias?.trim(),
      customerMobileNo: (
        payload.customerMobileNo ||
        payload.customerMobile
      )?.trim(),
      customerName: payload.customerName?.trim(),
      customerID: payload.customerID?.trim(),
      cardNo: payload.cardNo?.trim(),
      cardExpiry: payload.cardExpiry?.trim(),
      nameOnCard: payload.nameOnCard?.trim(),
      cvv: payload.cvv?.trim(),
    };

    const { sortedEntries, secureHash } = this.generateSecureHash(
      body,
      trimmedSecretKey,
    );
    const requestJson = Object.fromEntries([
      ...sortedEntries,
      ['secureHash', secureHash],
    ]);

    this.logger.log(
      `=== JIOPAY INITIATE SALE START === merchantTxnNo=${payload.felexeiTransactionId} payType=${payload.payType}`,
    );

    let response;
    try {
      response = await axios.post(resolvedUrl, requestJson, {
        timeout: 60000,
        headers: {
          accept: 'application/json',
          'Content-Type': 'application/json',
        },
      });
    } catch (error) {
      if (axios.isAxiosError(error) && error.code === 'ECONNABORTED') {
        throw new RpcException({
          status: 'error',
          message: 'JioPay API timeout - server not responding',
        });
      }
      if (axios.isAxiosError(error) && error.response?.data) {
        const errData = error.response.data as {
          responseCode?: string;
          merchantTxnNo?: string;
          responseDescription?: string;
          respDescription?: string;
          message?: string;
        };
        this.logger.warn(
          `JioPay initiateSale HTTP error status=${error.response.status} responseCode=${errData.responseCode ?? '-'} merchantTxnNo=${errData.merchantTxnNo ?? payload.felexeiTransactionId}`,
        );
        throw new RpcException({
          status: 'error',
          message:
            errData.responseDescription ??
            errData.respDescription ??
            errData.message ??
            `JioPay initiateSale failed (responseCode=${errData.responseCode ?? 'unknown'}, merchantTxnNo=${errData.merchantTxnNo ?? payload.felexeiTransactionId})`,
        });
      }
      throw error;
    }

    const data = response.data as {
      responseCode?: string;
      responseDescription?: string;
      respDescription?: string;
      message?: string;
      merchantId?: string;
      aggregatorID?: string | null;
      merchantTxnNo?: string;
      redirectURI?: string | null;
      showOTPCapturePage?: string | null;
      generateOTPURI?: string | null;
      verifyOTPURI?: string | null;
      authorizeURI?: string | null;
      tranCtx?: string | null;
      secureHash?: string | null;
    };
    this.logger.log(
      `JioPay initiateSale responseCode=${data?.responseCode ?? '-'} merchantTxnNo=${data?.merchantTxnNo ?? payload.felexeiTransactionId} tranCtx=${data?.tranCtx ?? '-'}`,
    );

    if (data.secureHash) {
      this.verifyInitiateSaleResponseHash(data, trimmedSecretKey);
    }

    let patched;
    try {
      patched = applyTranCtxToRedirectUri({
        responseCode: data.responseCode,
        merchantId: data.merchantId,
        aggregatorID: data.aggregatorID,
        merchantTxnNo: data.merchantTxnNo ?? payload.felexeiTransactionId,
        redirectURI: data.redirectURI,
        showOTPCapturePage: data.showOTPCapturePage,
        generateOTPURI: data.generateOTPURI,
        verifyOTPURI: data.verifyOTPURI,
        authorizeURI: data.authorizeURI,
        tranCtx: data.tranCtx,
      });
    } catch (error) {
      if (error instanceof JiopayRedirectError) {
        throw new RpcException({
          status: 'error',
          message: error.message,
        });
      }
      throw error;
    }

    return {
      responseCode: patched.responseCode,
      redirectURI: patched.redirectURI,
      tranCtx: patched.tranCtx,
      showOTPCapturePage: patched.showOTPCapturePage ?? undefined,
      generateOTPURI: patched.generateOTPURI ?? undefined,
      verifyOTPURI: patched.verifyOTPURI ?? undefined,
      authorizeURI: patched.authorizeURI ?? undefined,
    };
  }

  private verifyInitiateSaleResponseHash(
    data: {
      responseCode?: string;
      merchantId?: string;
      aggregatorID?: string | null;
      merchantTxnNo?: string;
      redirectURI?: string | null;
      showOTPCapturePage?: string | null;
      generateOTPURI?: string | null;
      verifyOTPURI?: string | null;
      authorizeURI?: string | null;
      tranCtx?: string | null;
      secureHash?: string | null;
    },
    secretKey: string,
  ) {
    const received = String(data.secureHash ?? '').trim().toLowerCase();
    const { secureHash: expected } = this.generateSecureHash(
      {
        responseCode: data.responseCode,
        merchantId: data.merchantId,
        aggregatorID: data.aggregatorID,
        merchantTxnNo: data.merchantTxnNo,
        redirectURI: data.redirectURI,
        showOTPCapturePage: data.showOTPCapturePage,
        generateOTPURI: data.generateOTPURI,
        verifyOTPURI: data.verifyOTPURI,
        authorizeURI: data.authorizeURI,
        tranCtx: data.tranCtx,
      },
      secretKey,
    );
    if (received !== expected.toLowerCase()) {
      throw new RpcException({
        status: 'error',
        message: `JioPay initiateSale secureHash mismatch (responseCode=${data.responseCode ?? 'unknown'}, merchantTxnNo=${data.merchantTxnNo ?? 'unknown'})`,
      });
    }
  }

  /** FEL + YYYYMMDD + 9 digits = 20 chars (JioPay merchantTxnNo max). */
  private generateSaleTxnId(): string {
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const rand = String(randomInt(0, 1_000_000_000)).padStart(9, '0');
    return `FEL${ymd}${rand}`;
  }

  private formatTxnDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return `${y}${m}${d}${hh}${mm}${ss}`;
  }

  async saveCallback(
    idempotencyKey: string,
    payload: Record<string, unknown>,
  ) {
    const existing = await this.callbackRepo.findOne({
      where: { idempotencyKey },
    });
    if (existing) {
      return { status: 'duplicate' };
    }
    const record = this.callbackRepo.create({ idempotencyKey, payload });
    await this.callbackRepo.save(record);

    const merchantTxnNo = String(
      payload.merchantTxnNo ?? payload.merchantRefNo ?? '',
    ).trim();
    const jioTxnId = String(payload.txnID ?? payload.txnId ?? '').trim();
    const responseCode = String(payload.responseCode ?? '').trim();

    if (merchantTxnNo) {
      const txn = await this.transactionRepo.findOne({
        where: [
          { felexeiTransactionId: merchantTxnNo },
          { merchantRefNo: merchantTxnNo },
        ],
      });
      if (txn) {
        if (jioTxnId) {
          txn.jioTxnId = jioTxnId;
        }
        txn.status = mapJiopayPaymentStatus(responseCode);
        await this.transactionRepo.save(txn);
      }
    }

    return { status: 'saved' };
  }

  async listTransactions(query: TransactionListRequestDto) {
    const merchantIds = [
      ...(query.merchantIds ?? []),
      query.merchantId,
    ]
      .map((id) => String(id ?? '').trim())
      .filter(Boolean);
    const uniqueMerchantIds = [...new Set(merchantIds)];
    if (!uniqueMerchantIds.length) {
      throw new RpcException({
        status: 'error',
        message: 'merchantId is required',
      });
    }

    const page = Math.max(1, Number(query.page ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20) || 20));
    const { from, to } = this.resolveDateRange(query);

    const qb = this.transactionRepo
      .createQueryBuilder('txn')
      .where('txn.merchantId IN (:...merchantIds)', {
        merchantIds: uniqueMerchantIds,
      });

    const felexeiTransactionId = String(
      query.felexeiTransactionId ?? '',
    ).trim();
    if (felexeiTransactionId) {
      qb.andWhere('txn.felexeiTransactionId = :felexeiTransactionId', {
        felexeiTransactionId,
      });
    }

    const transactionId = String(query.transactionId ?? '').trim();
    if (transactionId) {
      qb.andWhere(
        '(txn.jioTxnId = :transactionId OR txn.transactionId = :transactionId OR txn.merchantRefNo = :transactionId)',
        { transactionId },
      );
    }

    if (from) {
      qb.andWhere('txn.createdAt >= :from', { from });
    }
    if (to) {
      qb.andWhere('txn.createdAt <= :to', { to });
    }

    qb.orderBy('txn.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();

    return {
      items: rows.map((txn) => ({
        merchantId: txn.merchantId,
        orderId: txn.orderId,
        transactionId: txn.transactionId,
        felexeiTransactionId: txn.felexeiTransactionId,
        jioTxnId: txn.jioTxnId ?? undefined,
        merchantRefNo: txn.merchantRefNo,
        amount: Number(txn.amount),
        currency: txn.currency,
        status: txn.status,
        tranCtx: txn.tranCtx ?? undefined,
        createdAt: txn.createdAt.toISOString(),
        updatedAt: txn.updatedAt.toISOString(),
      })),
      page,
      limit,
      total,
    };
  }

  private resolveDateRange(query: TransactionListRequestDto): {
    from?: Date;
    to?: Date;
  } {
    const fromRaw = String(query.fromDate ?? '').trim();
    const toRaw = String(query.toDate ?? '').trim();
    const dayRaw = String(query.date ?? '').trim();

    if (!fromRaw && !toRaw && dayRaw) {
      const day = this.parseFilterDate(dayRaw, 'date');
      const from = new Date(day);
      from.setUTCHours(0, 0, 0, 0);
      const to = new Date(day);
      to.setUTCHours(23, 59, 59, 999);
      return { from, to };
    }

    return {
      from: fromRaw ? this.parseFilterDate(fromRaw, 'fromDate') : undefined,
      to: toRaw ? this.parseFilterDate(toRaw, 'toDate', true) : undefined,
    };
  }

  private parseFilterDate(
    value: string,
    field: string,
    endOfDayIfDateOnly = false,
  ): Date {
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
    const parsed = new Date(dateOnly ? `${value}T00:00:00.000Z` : value);
    if (Number.isNaN(parsed.getTime())) {
      throw new RpcException({
        status: 'error',
        message: `Invalid ${field}`,
      });
    }
    if (dateOnly && endOfDayIfDateOnly) {
      parsed.setUTCHours(23, 59, 59, 999);
    }
    return parsed;
  }
}
