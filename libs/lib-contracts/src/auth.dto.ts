import { IsString } from 'class-validator';

export class AuthIssueTokenRequestDto {
  @IsString()
  merchantId!: string;

  @IsString()
  accessKey!: string;
}

export class AuthIssueTokenResponseDto {
  accessToken!: string;
  tokenType!: 'Bearer';
  expiresIn!: number;
  refreshToken!: string;
  refreshExpiresIn!: number;
}

export class AuthIntrospectRequestDto {
  @IsString()
  token!: string;
}

export class AuthIntrospectResponseDto {
  active!: boolean;
  merchantId?: string;
  exp?: number;
}
