import type { UserRole } from '@rebms/shared';

/** The caller, as resolved from a verified token and the users table. */
export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  brokerProfileId: string | null;
}
