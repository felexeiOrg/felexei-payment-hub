import { VendorKey } from '@felexei/lib-contracts';
import { VendorAdapter } from './adapter.interface';
import { JiopayAdapter } from './jiopay.adapter';

/**
 * Only JioPay is fully implemented in Felexei. Other vendors are stubbed out
 * and throw so callers can surface a clear "not implemented" error instead of
 * silently returning incorrect data.
 */
export class VendorAdapterFactory {
  static getAdapter(vendorKey: VendorKey): VendorAdapter {
    switch (vendorKey) {
      case VendorKey.JIOPAY:
        return new JiopayAdapter();
      default:
        throw new Error(`Vendor not implemented: ${vendorKey}`);
    }
  }
}
