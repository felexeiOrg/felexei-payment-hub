import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes, randomUUID, createHash } from 'crypto';
import { Repository } from 'typeorm';
import {
  MerchantAssignedVendorDto,
  MerchantCreateVendorMappingRequestDto,
  MerchantGetVendorCredentialRequestDto,
  MerchantGetVendorMappingsRequestDto,
  MerchantGetVendorMappingsResponseDto,
  VendorKey,
} from '@felexei/lib-contracts';
import { AuditService } from '@felexei/lib-audit';
import {
  MerchantCreateRequestDto,
  MerchantCreateResponseDto,
  MerchantResolveVendorResponseDto,
} from '@felexei/lib-contracts';
import { Merchant } from './entities/merchant.entity';
import { MerchantCredential } from './entities/merchant-credential.entity';
import { MerchantCallbackUrl } from './entities/merchant-callback-url.entity';
import { MerchantVendorMapping } from './entities/merchant-vendor-mapping.entity';
import { MerchantVendorCredential } from './entities/merchant-vendor-credential.entity';
import { MerchantEventLog } from './entities/merchant-event-log.entity';
import { decryptSecret, encryptSecret } from './crypto/credential-crypto';

@Injectable()
export class FelexeiMerchantOnboardingService {
  constructor(
    @InjectRepository(Merchant)
    private readonly merchantRepo: Repository<Merchant>,
    @InjectRepository(MerchantCredential)
    private readonly credentialRepo: Repository<MerchantCredential>,
    @InjectRepository(MerchantCallbackUrl)
    private readonly callbackRepo: Repository<MerchantCallbackUrl>,
    @InjectRepository(MerchantVendorMapping)
    private readonly vendorMappingRepo: Repository<MerchantVendorMapping>,
    @InjectRepository(MerchantVendorCredential)
    private readonly vendorCredentialRepo: Repository<MerchantVendorCredential>,
    @InjectRepository(MerchantEventLog)
    private readonly eventLogRepo: Repository<MerchantEventLog>,
    private readonly auditService: AuditService,
  ) {}

  async createMerchant(
    body: MerchantCreateRequestDto & Record<string, unknown>,): Promise<MerchantCreateResponseDto> {
    const name =
      body.name ??
      (body.merchantName as string | undefined) ??
      'Unnamed Merchant';
    const email =
      body.email ??
      (body.contactDetails as { email?: string } | undefined)?.email ??
      'unknown@example.com';
    const mappedVendorKey =
      (
        body.vendorMapping as Array<{
          vendorKey?: VendorKey;
          priority?: number;
        }>
      )?.sort((a, b) => (a.priority ?? 1) - (b.priority ?? 1))?.[0]?.vendorKey;
    const merchantId = `FEL${randomUUID()
      .replace(/-/g, '')
      .slice(0, 12)
      .toUpperCase()}`;
    const accessKey = randomBytes(24).toString('hex');
    const vendorKey =
      body.vendorKey ??
      mappedVendorKey ??
      (process.env.DEFAULT_VENDOR_KEY as VendorKey | undefined) ??
      VendorKey.GENCASH;

    const partnerId =
      typeof body.partnerId === 'string' && body.partnerId.trim() !== ''
        ? body.partnerId.trim()
        : null;
    const merchantDetails: Record<string, unknown> = {
      merchantName: body.merchantName ?? name,
      legalEntityType: body.legalEntityType ?? null,
      registrationNumber: body.registrationNumber ?? null,
      taxIdentification: body.taxIdentification ?? null,
      contactDetails: body.contactDetails ?? null,
      bankAccount: body.bankAccount ?? null,
      callbackConfig: body.callbackConfig ?? null,
    };
    const merchant = this.merchantRepo.create({
      merchantId,
      name,
      email,
      partnerId,
      merchantDetails,
    });

    await this.merchantRepo.save(merchant);

    const accessKeyHash = createHash('sha256').update(accessKey).digest('hex');
    const credential = this.credentialRepo.create({
      merchant,
      accessKeyHash,
    });
    await this.credentialRepo.save(credential);

    const callbackConfig =
      body.callbackConfig as
        | { transactionStatusUrl?: string; refundStatusUrl?: string }
        | undefined;
    const rawCallbackUrls = [
      ...(body.callbackUrls ?? []),
      callbackConfig?.transactionStatusUrl,
      callbackConfig?.refundStatusUrl,
    ];
    const callbackUrls = rawCallbackUrls
      .filter((url) => typeof url === 'string' && url.length > 0)
      .map((url) => this.callbackRepo.create({ merchant, url }));
    if (callbackUrls.length > 0) {
      await this.callbackRepo.save(callbackUrls);
    }

    const mappingInputs =
      body.vendorMapping && body.vendorMapping.length > 0
        ? body.vendorMapping
        : [
            {
              productCode: 'DEFAULT',
              vendorKey,
              priority: 1,
            },
          ];
    const mappings = this.buildVendorMappings(merchant, mappingInputs);
    if (mappings.length > 0) {
      await this.vendorMappingRepo.save(mappings);
    }

    this.auditService.emit('merchant.created', {
      merchantId,
      vendorKey,
      email,
    });

    return {
      merchantId,
      accessKey,
      vendorKey,
    };
  }

  async createVendorMapping(
    payload: MerchantCreateVendorMappingRequestDto,
  ): Promise<void> {
    const merchant = await this.merchantRepo.findOne({
      where: { merchantId: payload.merchantId },
      relations: ['vendorMappings'],
    });

    if (!merchant) {
      throw new NotFoundException('Merchant not found');
    }

    const existing = merchant.vendorMappings.find(
      (entry) =>
        entry.vendorKey === payload.vendorKey &&
        entry.productCode === payload.productCode,
    );
    if (existing) {
      return;
    }

    const mapping = this.vendorMappingRepo.create({
      merchant,
      vendorKey: payload.vendorKey,
      productCode: payload.productCode,
      priority: payload.priority ?? 1,
      isPrimary: payload.isPrimary ?? false,
    });

    await this.vendorMappingRepo.save(mapping);
    await this.recalculatePrimary(merchant, payload.productCode);
  }

  async resolveVendor(
   body:any
  ): Promise<MerchantResolveVendorResponseDto> {
    const { merchantId, productCode } = body;
    const merchant = await this.merchantRepo.findOne({
      where: { merchantId },
      relations: ['vendorMappings'],
    });

    if (!merchant) {
      throw new NotFoundException('Merchant not found');
    }

    if (merchant.isBlocked) {
      throw new ForbiddenException('Merchant is blocked');
    }

    const normalizedProductCode = productCode ?? 'DEFAULT';
    if (!merchant.vendorMappings || merchant.vendorMappings.length === 0) {
      const fallbackVendorKey =
        (process.env.DEFAULT_VENDOR_KEY as VendorKey | undefined) ??
        VendorKey.GENCASH;
      const mapping = this.vendorMappingRepo.create({
        merchant,
        vendorKey: fallbackVendorKey,
        productCode: normalizedProductCode,
        priority: 1,
        isPrimary: true,
      });
      await this.vendorMappingRepo.save(mapping);
      return {
        merchantId,
        vendorKey: mapping.vendorKey,
        productCode: mapping.productCode,
      };
    }

    const matchingMappings = merchant.vendorMappings.filter(
      (entry) => entry.productCode === normalizedProductCode,
    );
    const mapping =
      matchingMappings.sort((a, b) => a.priority - b.priority)[0] ??
      merchant.vendorMappings.find((entry) => entry.isPrimary) ??
      merchant.vendorMappings[0];

    if (!mapping) {
      throw new NotFoundException('Vendor mapping not found');
    }

    return {
      merchantId,
      vendorKey: mapping.vendorKey,
      productCode: mapping.productCode,
    };
  }

  async validateAccessKey(
    merchantId: string,
    accessKey: string,
  ): Promise<boolean> {
    const merchant = await this.merchantRepo.findOne({
      where: { merchantId },
      relations: ['credentials'],
    });

    if (!merchant) {
      return false;
    }

    if (merchant.isBlocked) {
      return false;
    }

    const accessKeyHash = createHash('sha256').update(accessKey).digest('hex');
    return merchant.credentials.some(
      (credential) => credential.accessKeyHash === accessKeyHash,
    );
  }

  async getBlockedStatus(merchantId: string): Promise<boolean> {
    const merchant = await this.merchantRepo.findOne({
      where: { merchantId },
      select: ['isBlocked'],
    });
    return merchant?.isBlocked ?? false;
  }

  async setBlocked(merchantId: string, isBlocked: boolean): Promise<void> {
    const merchant = await this.merchantRepo.findOne({
      where: { merchantId },
    });
    if (!merchant) {
      throw new NotFoundException(`Merchant not found: ${merchantId}`);
    }
    merchant.isBlocked = isBlocked;
    await this.merchantRepo.save(merchant);
  }

  async getFelexeiMidByVendorMerchantId(
    vendorKey: VendorKey,
    vendorMerchantId: string,
  ): Promise<string | null> {
    if (!vendorMerchantId || String(vendorMerchantId).trim() === '') {
      return null;
    }
    const credential = await this.vendorCredentialRepo.findOne({
      where: { vendorKey, vendorMerchantId: String(vendorMerchantId).trim() },
      relations: ['merchant'],
    });
    return credential?.merchant?.merchantId ?? null;
  }

  /** Returns partnerId for a merchant (by felexei merchant ID). Null if merchant is direct (no partner). */
  async getPartnerIdByMerchantId(merchantId: string): Promise<string | null> {
    if (!merchantId || String(merchantId).trim() === '') {
      return null;
    }
    const merchant = await this.merchantRepo.findOne({
      where: { merchantId: merchantId.trim() },
    });
    return merchant?.partnerId?.trim() ?? null;
  }

  /** Returns all merchants under a partner with full details (GST, PAN, bank, contact, etc.). Partner can only see their merchants. */
  async getMerchantsByPartner(
    partnerId: string,
  ): Promise<
    Array<{
      merchantId: string;
      name: string;
      email: string;
      merchantName?: string;
      legalEntityType?: string;
      registrationNumber?: string;
      taxIdentification?: { pan?: string; gst?: string };
      contactDetails?: {
        email?: string;
        phone?: string;
        address?: Record<string, string>;
      };
      bankAccount?: {
        accountHolderName?: string;
        accountNumber?: string;
        ifscCode?: string;
        bankName?: string;
      };
      callbackConfig?: {
        transactionStatusUrl?: string;
        refundStatusUrl?: string;
      };
      vendorMapping?: Array<{ productCode: string; vendorKey: string; priority?: number }>;
    }>
  > {
    if (!partnerId || String(partnerId).trim() === '') {
      return [];
    }
    const merchants = await this.merchantRepo.find({
      where: { partnerId: partnerId.trim() },
      order: { createdAt: 'DESC' },
      relations: ['callbackUrls', 'vendorMappings'],
    });
    return merchants.map((m) => {
      const details = (m.merchantDetails as Record<string, unknown>) ?? {};
      const callbackUrls = (m.callbackUrls ?? []).map((u) => u.url).filter(Boolean);
      const cbConfig = details.callbackConfig as { transactionStatusUrl?: string; refundStatusUrl?: string } | undefined;
      const transactionUrl = cbConfig?.transactionStatusUrl ?? callbackUrls[0] ?? undefined;
      const refundUrl = cbConfig?.refundStatusUrl ?? callbackUrls[1] ?? undefined;
      return {
        merchantId: m.merchantId,
        name: m.name,
        email: m.email,
        merchantName: (details.merchantName as string) ?? m.name,
        legalEntityType: details.legalEntityType as string | undefined,
        registrationNumber: details.registrationNumber as string | undefined,
        taxIdentification: details.taxIdentification as { pan?: string; gst?: string } | undefined,
        contactDetails: details.contactDetails as
          | { email?: string; phone?: string; address?: Record<string, string> }
          | undefined,
        bankAccount: details.bankAccount as
          | { accountHolderName?: string; accountNumber?: string; ifscCode?: string; bankName?: string }
          | undefined,
        callbackConfig: {
          transactionStatusUrl: transactionUrl,
          refundStatusUrl: refundUrl,
        },
        vendorMapping: (m.vendorMappings ?? []).map((vm) => ({
          productCode: vm.productCode,
          vendorKey: vm.vendorKey,
          priority: vm.priority,
        })),
      };
    });
  }

  /** Returns all merchant IDs (felexei + vendor) for a partner – for transaction list filter. Partner sees only their merchants' transactions. */
  async getMerchantIdsForPartner(partnerId: string): Promise<string[]> {
    if (!partnerId || String(partnerId).trim() === '') {
      return [];
    }
    const merchants = await this.merchantRepo.find({
      where: { partnerId: partnerId.trim() },
      relations: ['vendorCredentials'],
    });
    const ids: string[] = [];
    for (const m of merchants) {
      ids.push(m.merchantId);
      if (m.vendorCredentials?.length) {
        ids.push(...m.vendorCredentials.map((c) => c.vendorMerchantId));
      }
    }
    return [...new Set(ids)];
  }

  /** Returns Felexei MID plus all vendor merchant IDs for that merchant (for transaction list filter). */
  async getMerchantIdsForFilter(felexeiMid: string): Promise<string[]> {
    if (!felexeiMid || String(felexeiMid).trim() === '') {
      return [];
    }
    const merchant = await this.merchantRepo.findOne({
      where: { merchantId: felexeiMid.trim() },
      relations: ['vendorCredentials'],
    });
    if (!merchant?.vendorCredentials?.length) {
      return [felexeiMid.trim()];
    }
    const ids = [
      felexeiMid.trim(),
      ...merchant.vendorCredentials.map((c) => c.vendorMerchantId),
    ];
    return [...new Set(ids)];
  }

  async getCallbackUrls(merchantId: string): Promise<string[]> {
    const merchant = await this.merchantRepo.findOne({
      where: { merchantId },
      relations: ['callbackUrls'],
    });

    if (!merchant) {
      return [];
    }

    return merchant.callbackUrls
      .filter((entry) => entry.isActive)
      .map((entry) => entry.url);
  }

  async setVendorCredentials(payload: {
    merchantId: string;
    productCode?: string;
    vendorKey: VendorKey;
    vendorMerchantId: string;
    vendorAccessKey: string;
    saltKey?: string;
    encryptDecryptKey?: string;
    userId?: string;
  }): Promise<void> {
    const merchant = await this.merchantRepo.findOne({
      where: { merchantId: payload.merchantId },
      relations: ['vendorMappings'],
    });

    if (!merchant) {
      throw new NotFoundException('Merchant not found');
    }

    const existing = await this.vendorCredentialRepo.findOne({
      where: { merchant: { id: merchant.id }, vendorKey: payload.vendorKey },
      relations: ['merchant'],
    });

    const productCode = payload.productCode ?? 'DEFAULT';
    if (existing) {
      const nextMerchantId = payload.vendorMerchantId;
      const nextAccessKey = payload.vendorAccessKey;
      const nextSaltKey = payload.saltKey ?? null;
      const nextEncryptDecryptKey = payload.encryptDecryptKey ?? null;
      const nextUserId = payload.userId ?? null;
      const shouldUpdate =
        existing.vendorMerchantId !== nextMerchantId ||
        decryptSecret(existing.vendorAccessKey) !== nextAccessKey ||
        (decryptSecret(existing.saltKey) ?? null) !== nextSaltKey ||
        (decryptSecret(existing.encryptDecryptKey) ?? null) !==
          nextEncryptDecryptKey ||
        (existing.userId ?? null) !== nextUserId;
      if (!shouldUpdate) {
        return;
      }
      existing.vendorMerchantId = nextMerchantId;
      existing.vendorAccessKey = encryptSecret(nextAccessKey);
      existing.saltKey = nextSaltKey ? encryptSecret(nextSaltKey) : undefined;
      existing.encryptDecryptKey = nextEncryptDecryptKey
        ? encryptSecret(nextEncryptDecryptKey)
        : undefined;
      existing.userId = nextUserId ?? undefined;
      await this.vendorCredentialRepo.save(existing);
      await this.ensureVendorMapping(
        merchant,
        payload.vendorKey,
        productCode,
      );
      return;
    }

    const record = this.vendorCredentialRepo.create({
      merchant,
      vendorKey: payload.vendorKey,
      vendorMerchantId: payload.vendorMerchantId,
      vendorAccessKey: encryptSecret(payload.vendorAccessKey),
      saltKey: payload.saltKey ? encryptSecret(payload.saltKey) : undefined,
      encryptDecryptKey: payload.encryptDecryptKey
        ? encryptSecret(payload.encryptDecryptKey)
        : undefined,
      userId: payload.userId,
    });

    await this.vendorCredentialRepo.save(record);
    await this.ensureVendorMapping(merchant, payload.vendorKey, productCode);
  }

  private async ensureVendorMapping(
    merchant: Merchant,
    vendorKey: VendorKey,
    productCode: string,
  ): Promise<void> {
    const existing = (merchant.vendorMappings ?? []).find(
      (entry) =>
        entry.vendorKey === vendorKey && entry.productCode === productCode,
    );
    if (existing) {
      return;
    }

    const mapping = this.vendorMappingRepo.create({
      merchant,
      vendorKey,
      productCode,
      priority: 2,
      isPrimary: false,
    });
    await this.vendorMappingRepo.save(mapping);
    await this.recalculatePrimary(merchant, productCode);
  }

  async updateVendorPriority(payload: {
    merchantId: string;
    vendorKey: VendorKey;
    productCode: string;
    priority?: number;
  }): Promise<void> {
    const merchant = await this.merchantRepo.findOne({
      where: { merchantId: payload.merchantId },
      relations: ['vendorMappings'],
    });

    if (!merchant) {
      throw new NotFoundException('Merchant not found');
    }

    const productCode = payload.productCode ?? 'DEFAULT';
    const forProduct = merchant.vendorMappings.filter(
      (entry) => entry.productCode === productCode,
    );

    let mapping = forProduct.find(
      (entry) => entry.vendorKey === payload.vendorKey,
    );

    if (!mapping) {
      mapping = this.vendorMappingRepo.create({
        merchant,
        vendorKey: payload.vendorKey,
        productCode,
        priority: payload.priority ?? 1,
        isPrimary: false,
      });
      forProduct.push(mapping);
    }

    const updated: MerchantVendorMapping[] = [];
    const targetPriority = payload.priority ?? 1;

    for (const entry of forProduct) {
      if (entry.vendorKey === payload.vendorKey) {
        if (entry.priority !== targetPriority) {
          entry.priority = targetPriority;
          updated.push(entry);
        }
        if (!entry.isPrimary) {
          entry.isPrimary = true;
          updated.push(entry);
        }
      } else {
        if (entry.priority !== 2) {
          entry.priority = 2;
          updated.push(entry);
        }
        if (entry.isPrimary) {
          entry.isPrimary = false;
          updated.push(entry);
        }
      }
    }

    if (updated.length === 0) {
      return;
    }

    await this.vendorMappingRepo.save(updated);
  }

  async getVendorCredentials(
   body: MerchantGetVendorCredentialRequestDto 
  ): Promise<{
    vendorMerchantId?: string;
    vendorAccessKey?: string;
    saltKey?: string;
    encryptDecryptKey?: string;
    userId?: string;
  }> {
    const credential = await this.vendorCredentialRepo.findOne({
      where: { vendorKey: body.vendorKey, merchant: { merchantId: body.merchantId } },
      relations: ['merchant'],
    });

    if (!credential) {
      return {};
    }

    return {
      vendorMerchantId: credential.vendorMerchantId,
      vendorAccessKey: decryptSecret(credential.vendorAccessKey),
      saltKey: decryptSecret(credential.saltKey),
      encryptDecryptKey: decryptSecret(credential.encryptDecryptKey),
      userId: credential.userId,
    };
  }

  async getVendorMappings(
    body: MerchantGetVendorMappingsRequestDto,
  ): Promise<MerchantGetVendorMappingsResponseDto> {
    const merchant = await this.merchantRepo.findOne({
      where: { merchantId: body.merchantId },
      relations: ['vendorMappings', 'vendorCredentials'],
    });

    if (!merchant) {
      throw new NotFoundException('Merchant not found');
    }

    const productCode = body.productCode ?? 'DEFAULT';
    const mappings = merchant.vendorMappings.filter(
      (entry) => entry.productCode === productCode,
    );
    const credentialsByVendor = new Map(
      (merchant.vendorCredentials ?? []).map((entry) => [
        entry.vendorKey,
        entry,
      ]),
    );

    const response: MerchantAssignedVendorDto[] = mappings
      .sort((a, b) => a.priority - b.priority)
      .map((entry) => {
        const credentials = credentialsByVendor.get(entry.vendorKey);
        return {
          vendorKey: entry.vendorKey,
          productCode: entry.productCode,
          priority: entry.priority,
          isPrimary: entry.isPrimary,
          vendorMerchantId: credentials?.vendorMerchantId,
          vendorAccessKey: decryptSecret(credentials?.vendorAccessKey),
          saltKey: decryptSecret(credentials?.saltKey),
          encryptDecryptKey: decryptSecret(credentials?.encryptDecryptKey),
          userId: credentials?.userId,
        };
      });

    return {
      merchantId: body.merchantId,
      mappings: response,
    };
  }

  async logEvent(payload: {
    merchantId?: string;
    eventType: string;
    source?: string;
    status?: string;
    vendorKey?: VendorKey;
    payload?: Record<string, unknown>;
  }): Promise<void> {
    const record = this.eventLogRepo.create({
      merchantId: payload.merchantId,
      eventType: payload.eventType,
      source: payload.source,
      status: payload.status,
      vendorKey: payload.vendorKey,
      payload: payload.payload,
    });
    await this.eventLogRepo.save(record);
  }

  private buildVendorMappings(
    merchant: Merchant,
    vendorMapping: Array<{
      productCode: string;
      vendorKey: VendorKey;
      priority?: number;
    }>,
  ): MerchantVendorMapping[] {
    const mappings = vendorMapping.map((entry) =>
      this.vendorMappingRepo.create({
        merchant,
        vendorKey: entry.vendorKey,
        productCode: entry.productCode ?? 'DEFAULT',
        priority: entry.priority ?? 1,
        isPrimary: false,
      }),
    );

    const byProduct = new Map<string, MerchantVendorMapping[]>();
    for (const mapping of mappings) {
      const list = byProduct.get(mapping.productCode) ?? [];
      list.push(mapping);
      byProduct.set(mapping.productCode, list);
    }

    for (const [, list] of byProduct) {
      list.sort((a, b) => a.priority - b.priority);
      if (list[0]) {
        list[0].isPrimary = true;
      }
    }

    return mappings;
  }

  private async recalculatePrimary(
    merchant: Merchant,
    productCode: string,
  ): Promise<void> {
    const allMappings = await this.vendorMappingRepo.find({
      where: { merchant: { id: merchant.id }, productCode },
      relations: ['merchant'],
    });

    if (allMappings.length === 0) {
      return;
    }

    const sorted = [...allMappings].sort((a, b) => a.priority - b.priority);
    const primaryId = sorted[0].id;
    const updated: MerchantVendorMapping[] = [];
    for (const entry of allMappings) {
      const shouldBePrimary = entry.id === primaryId;
      if (entry.isPrimary !== shouldBePrimary) {
        entry.isPrimary = shouldBePrimary;
        updated.push(entry);
      }
    }

    if (updated.length > 0) {
      await this.vendorMappingRepo.save(updated);
    }
  }
}
