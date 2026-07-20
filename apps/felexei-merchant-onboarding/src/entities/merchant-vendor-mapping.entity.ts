import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { VendorKey } from '@felexei/lib-contracts';
import { Merchant } from './merchant.entity';

@Entity({ name: 'merchant_vendor_mappings' })
export class MerchantVendorMapping {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Merchant, (merchant) => merchant.vendorMappings, {
    onDelete: 'CASCADE',
  })
  merchant!: Merchant;

  @Column({ type: 'varchar' })
  vendorKey!: VendorKey;

  @Column({ default: 'DEFAULT' })
  productCode!: string;

  @Column({ default: true })
  isPrimary!: boolean;

  @Column({ default: 1 })
  priority!: number;

  @CreateDateColumn()
  createdAt!: Date;
}
