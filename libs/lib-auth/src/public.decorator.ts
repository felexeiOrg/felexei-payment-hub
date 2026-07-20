import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Marks a route as public – skips auth guard. Use for auth/token, vendor callbacks. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
