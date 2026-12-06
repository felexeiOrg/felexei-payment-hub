import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'jiopay_transactions' })
export class JiopayTransaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Legacy / internal key; prefer felexeiTransactionId for merchant APIs. */
  @Column()
  transactionId!: string;

  @Index({ unique: true })
  @Column()
  felexeiTransactionId!: string;

  /** Ref sent to JioPay as merchantRefNo / merchantTxnNo (same as felexeiTransactionId). */
  @Column()
  merchantRefNo!: string;

  /** JioPay txnID from callback / status (populated after payment). */
  @Column({ nullable: true })
  jioTxnId?: string;

  /** JioPay Step 2 session (`tranCtx`), keyed with merchantTxnNo / felexeiTransactionId. */
  @Column({ nullable: true })
  tranCtx?: string;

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

  @Column({ nullable: true })
  qrData?: string;

  /** INITIATED | PENDING_CUSTOMER_AUTH | PENDING | SUCCESS | FAILED */
  @Column({ default: 'INITIATED' })
  status!: string;

  @Column({ type: 'jsonb', nullable: true })
  raw?: Record<string, unknown>;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
