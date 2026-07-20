import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Merchant } from './merchant.entity';

@Entity({ name: 'merchant_credentials' })
export class MerchantCredential {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Merchant, (merchant) => merchant.credentials, {
    onDelete: 'CASCADE',
  })
  merchant!: Merchant;

  @Column()
  accessKeyHash!: string;

  @CreateDateColumn()
  createdAt!: Date;
}
