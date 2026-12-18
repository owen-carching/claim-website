import { FridayRoleId, Role, User } from "./types";

export interface SessionUser {
  userId?: string;
  name: string;
  email: string;
  role: Role;
  roleId: FridayRoleId;
  empCode: string;
  department: string;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankAccountHolder?: string | null;
}

export const MALAYSIAN_BANKS = [
  "Maybank",
  "CIMB Bank",
  "Public Bank",
  "RHB Bank",
  "Hong Leong Bank",
  "AmBank",
  "Bank Islam",
  "OCBC Bank",
  "UOB Malaysia",
  "HSBC Bank",
  "Standard Chartered",
  "Alliance Bank",
  "Affin Bank",
  "Bank Rakyat",
  "BSN",
] as const;

export const DIRECTORY_ACCOUNTS: SessionUser[] = [];

export const DEFAULT_SESSION_USER: SessionUser = {
  userId: "standalone-admin",
  name: "Claims Console",
  email: "admin@company.com.my",
  role: "FINANCE",
  roleId: 1,
  empCode: "ADM-0001",
  department: "Administration",
  bankName: null,
  bankAccountNumber: null,
  bankAccountHolder: null,
};

export function toClientUser(session: SessionUser, dbId?: string): User {
  return {
    id: dbId || session.userId || session.email,
    name: session.name,
    email: session.email,
    role: session.role,
    roleId: session.roleId,
    empCode: session.empCode,
    department: session.department,
    bankName: session.bankName ?? null,
    bankAccountNumber: session.bankAccountNumber ?? null,
    bankAccountHolder: session.bankAccountHolder ?? null,
  };
}
