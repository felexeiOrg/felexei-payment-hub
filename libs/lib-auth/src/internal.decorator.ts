import { SetMetadata } from '@nestjs/common';

export const IS_INTERNAL_KEY = 'isInternal';

/** Marks a route as internal-only – requires x-internal-api-key header. Use for block/unblock, internal upsert. */
export const Internal = () => SetMetadata(IS_INTERNAL_KEY, true);
