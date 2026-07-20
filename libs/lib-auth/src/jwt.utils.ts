import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class JwtUtils {
  constructor(private readonly jwtService: JwtService) {}

  signAccessToken(payload: Record<string, unknown>): string {
    return this.jwtService.sign(payload);
  }

  signRefreshToken(
    payload: Record<string, unknown>,
    expiresInSeconds: number,
  ): string {
    return this.jwtService.sign(payload, { expiresIn: expiresInSeconds });
  }

  verifyAccessToken<T extends Record<string, unknown>>(token: string): T {
    return this.jwtService.verify<T>(token);
  }

  verifyRefreshToken<T extends Record<string, unknown>>(token: string): T {
    return this.jwtService.verify<T>(token);
  }
}
