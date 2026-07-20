import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'callback' })
export class JiopayCallback {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  idempotencyKey!: string;

  @Column({ nullable: true })
  acqName?: string;

  @Column({ nullable: true })
  aggregatorID?: string;

  @Column({ nullable: true })
  TransmissionDateTime?: string;

  @Column({ nullable: true })
  paymentInstId?: string;

  @Column({ nullable: true })
  cardNetwork?: string;

  @Column({ nullable: true })
  customerMobileNo?: string;

  @Column({ nullable: true })
  customerEmailID?: string;

  @Column({ nullable: true })
  paymentSubInstType?: string;

  @Column({ nullable: true })
  paymentMode?: string;

  @Column({ nullable: true })
  amount?: string;

  @Column({ nullable: true })
  responseCode?: string;

  @Column({ nullable: true })
  respDescription?: string;

  @Column({ nullable: true })
  merchantId?: string;

  @Column({ nullable: true })
  merchantTxnNo?: string;

  @Column({ nullable: true })
  txnID?: string;

  @Column({ nullable: true })
  paymentDateTime?: string;

  @Column({ nullable: true })
  paymentID?: string;

  @Column({ type: 'boolean', nullable: true })
  oth_charge?: boolean;

  @Column({ nullable: true })
  secureHash?: string;

  @Column({ type: 'jsonb', nullable: true })
  payload?: Record<string, unknown>;

  @CreateDateColumn()
  receivedAt!: Date;
}
