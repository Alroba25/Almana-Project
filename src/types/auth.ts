export interface AdminUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly isActive: boolean;
  readonly lastLoginAt: string | null;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
}

export interface LoginPayload {
  readonly email: string;
  readonly password: string;
}

export interface AuthAdminResponseData {
  readonly admin: AdminUser;
}

export type AuthSessionStatus =
  | 'checking'
  | 'authenticated'
  | 'unauthenticated';

export interface AuthGuardStatus {
  readonly enforceGuard: boolean;
  readonly cookieNameConfigured: boolean;
  readonly hasSessionCookie: boolean;
}
