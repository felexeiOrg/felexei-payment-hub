import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { VendorKey } from '@felexei/lib-contracts';

@Entity({ name: 'merchant_event_logs' })
export class MerchantEventLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ nullable: true })
  merchantId?: string;

  @Column()
  eventType!: string;

  @Column({ nullable: true })
  source?: string;

  @Column({ nullable: true })
  status?: string;

  @Column({ type: 'varchar', nullable: true })
  vendorKey?: VendorKey;

  @Column({ type: 'jsonb', nullable: true })
  payload?: Record<string, unknown>;

  @CreateDateColumn()
  createdAt!: Date;
}
