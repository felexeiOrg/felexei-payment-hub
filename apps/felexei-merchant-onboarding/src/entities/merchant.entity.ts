import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { MerchantCredential } from './merchant-credential.entity';
import { MerchantCallbackUrl } from './merchant-callback-url.entity';
import { MerchantVendorMapping } from './merchant-vendor-mapping.entity';
import { MerchantVendorCredential } from './merchant-vendor-credential.entity';

@Entity({ name: 'merchants' })
export class Merchant {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  merchantId!: string;

  @Column()
  name!: string;

  @Column()
  email!: string;

  @Column({ name: 'partner_id', type: 'varchar', length: 64, nullable: true })
  partnerId!: string | null;

  @Column({ name: 'is_blocked', type: 'boolean', default: false })
  isBlocked!: boolean;

  @Column({ name: 'merchant_details', type: 'jsonb', nullable: true })
  merchantDetails!: Record<string, unknown> | null;

  @OneToMany(() => MerchantCredential, (cred) => cred.merchant, {
    cascade: true,
  })
  credentials!: MerchantCredential[];

  @OneToMany(() => MerchantCallbackUrl, (callback) => callback.merchant, {
    cascade: true,
  })
  callbackUrls!: MerchantCallbackUrl[];

  @OneToMany(() => MerchantVendorMapping, (mapping) => mapping.merchant, {
    cascade: true,
  })
  vendorMappings!: MerchantVendorMapping[];

  @OneToMany(
    () => MerchantVendorCredential,
    (credential) => credential.merchant,
    { cascade: true },
  )
  vendorCredentials!: MerchantVendorCredential[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
