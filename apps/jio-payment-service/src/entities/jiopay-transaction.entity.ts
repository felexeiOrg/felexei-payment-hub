import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'jiopay_transactions' })
export class JiopayTransaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  transactionId!: string;

  @Column({ nullable: true })
  felexeiTransactionId?: string;

  @Column({ nullable: true })
  externalClientId?: string;

  @Column()
  merchantId!: string;

  @Column()
  orderId!: string;

  @Column('decimal', { precision: 12, scale: 2 })
  amount!: number;

  @Column()
  currency!: string;

  @Column()
  qrData!: string;

  @Column({ type: 'jsonb', nullable: true })
  raw?: Record<string, unknown>;

  @CreateDateColumn()
  createdAt!: Date;
}
