import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { VendorKey } from '@felexei/lib-contracts';
import { Merchant } from './merchant.entity';

@Entity({ name: 'merchant_vendor_credentials' })
export class MerchantVendorCredential {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Merchant, (merchant) => merchant.vendorCredentials, {
    onDelete: 'CASCADE',
  })
  merchant!: Merchant;

  @Column({ type: 'varchar' })
  vendorKey!: VendorKey;

  @Column()
  vendorMerchantId!: string;

  /** AES-GCM encrypted vendor access key (ENCRYPTION_KEY). */
  @Column()
  vendorAccessKey!: string;

  @Column({ nullable: true })
  saltKey?: string;

  @Column({ nullable: true })
  encryptDecryptKey?: string;

  @Column({ nullable: true })
  userId?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
