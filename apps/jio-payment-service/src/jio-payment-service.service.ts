import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import axios from 'axios';
import axiosRetry from 'axios-retry';
import { createHmac } from 'crypto';
import { Repository } from 'typeorm';
import { VendorGenerateQrRequestDto } from '@felexei/lib-contracts';
import { RpcException } from '@nestjs/microservices';
import { JiopayTransaction } from './entities/jiopay-transaction.entity';
import { JiopayCallback } from './entities/jiopay-callback.entity';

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
    const existing = await this.transactionRepo.findOne({
      where: { orderId: payload.orderId },
    });
    if (existing) {
      throw new RpcException({
        status: 'error',
        message: 'Duplicate order ID',
      });
    }
    const response = await this.callVendorApi(payload);

    const record = this.transactionRepo.create({
      transactionId: payload.orderId,
      felexeiTransactionId: payload.felexeiTransactionId ?? payload.orderId,
      externalClientId: payload.orderId,
      merchantId: payload.merchantId,
      orderId: payload.orderId,
      amount: payload.amount,
      currency: payload.currency,
      qrData: response.qrString,
      raw: response,
    });

    await this.transactionRepo.save(record);

    return response;
  }

  async statusCheck(body: any) {
    const apiUrl = this.readEnv('JIOPAY_STATUS_API_URL');
    const baseUrl =
      this.readEnv('JIOPAY_BASE_URL') ?? 'https://uat.jiopay.co.in/tsp/pg/api';
    const merchantId =
      body?.merchantID?.trim?.() ??
      body?.merchantId?.trim?.() ??
      this.readEnv('JIOPAY_MERCHANT_ID');
    const secretKey =
      body?.vendorAccessKey?.trim?.() ?? this.readEnv('JIOPAY_SECRET_KEY');

    // No status API configured → mock success (local/dev).
    if (!apiUrl) {
      return 'success';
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

    const requestBody = {
      merchantID: trimmedMerchantId,
      aggregatorID: body?.aggregatorID?.trim?.(),
      merchantTxnNo: body?.merchantTxnNo?.trim?.(),
      originalTxnNo: body?.originalTxnNo?.trim?.(),
      amount: body?.amount?.toString?.().trim(),
      transactionType: body?.transactionType?.trim?.(),
      addlParam1: body?.addlParam1?.trim?.(),
      addlParam2: body?.addlParam2?.trim?.(),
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
    };
    const responseCode = data?.responseCode?.toString?.().trim();
    const txnResponseCode = data?.txnResponseCode?.toString?.().trim();
    const txnStatus = data?.txnStatus?.toString?.().trim();
    const responseOk = !responseCode || responseCode === '000';
    const txnCodeOk = !txnResponseCode || txnResponseCode === '000';
    const txnStatusOk = !txnStatus || txnStatus === 'SUC';

    if (!responseOk || !txnCodeOk || !txnStatusOk) {
      throw new RpcException({
        status: 'error',
        message:
          data?.txnRespDescription ??
          data?.respDescription ??
          'JioPay status check failed',
        vendorResponse: data,
      });
    }
    return data;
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

    // No QR endpoint configured → mock (local/dev). Payload vendor creds alone
    // must not force a call to a relative path like "/generateQR".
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
      respHeader?: { returnCode?: number; desc?: string };
      respBody?: { upiQR?: string; bharatQR?: string };
    };
    this.logger.log(`JioPay raw response: ${JSON.stringify(response.data)}`);
    if (data?.respHeader?.returnCode !== 200) {
      throw new RpcException({
        status: 'error',
        message: data?.respHeader?.desc ?? 'QR generation failed',
        vendorResponse: response.data,
      });
    }

    const qrString =
      requestType === 'BharatQR'
        ? data?.respBody?.bharatQR
        : data?.respBody?.upiQR;

    if (!qrString) {
      throw new RpcException({
        status: 'error',
        message: `No ${requestType} generated`,
        vendorResponse: response.data,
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
    const sortedEntries: Array<[string, string]> = Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([key, value]) => [key, String(value)] as [string, string])
      .sort(([a], [b]) => a.localeCompare(b));

    const valueString = sortedEntries.map(([, value]) => value).join('');
    const secureHash = createHmac('sha256', secretKey)
      .update(valueString)
      .digest('hex');

    return { sortedEntries, valueString, secureHash };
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
    return { status: 'saved' };
  }
}
