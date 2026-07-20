import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Merchant } from './merchant.entity';

@Entity({ name: 'merchant_callback_urls' })
export class MerchantCallbackUrl {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Merchant, (merchant) => merchant.callbackUrls, {
    onDelete: 'CASCADE',
  })
  merchant!: Merchant;

  @Column()
  url!: string;

  @Column({ default: true })
  isActive!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}
