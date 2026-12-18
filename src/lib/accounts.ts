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

export const DIRECTORY_ACCOUNTS: SessionUser[] = [
  {
    name: "Ahmad Faiz",
    email: "ahmad.faiz@company.com.my",
    role: "EMPLOYEE",
    roleId: 4,
    empCode: "EMP-0142",
    department: "Operations",
    bankName: "Maybank",
    bankAccountNumber: "1140-8823-4910",
    bankAccountHolder: "Ahmad Faiz Bin Razak",
  },
  {
    name: "Nurul Aisyah",
    email: "nurul.aisyah@company.com.my",
    role: "EMPLOYEE",
    roleId: 4,
    empCode: "EMP-0189",
    department: "Sales",
    bankName: "CIMB Bank",
    bankAccountNumber: "7614-2905-1182",
    bankAccountHolder: "Nurul Aisyah Binti Ismail",
  },
  {
    name: "Daniel Lim",
    email: "daniel.lim@company.com.my",
    role: "MANAGER",
    roleId: 3,
    empCode: "MGR-0024",
    department: "Engineering",
    bankName: "Public Bank",
    bankAccountNumber: "4820-1934-5501",
    bankAccountHolder: "Daniel Lim Wei Ming",
  },
  {
    name: "Siti Rahmah",
    email: "siti.rahmah@company.com.my",
    role: "FINANCE",
    roleId: 2,
    empCode: "FIN-0008",
    department: "Finance",
    bankName: "RHB Bank",
    bankAccountNumber: "2120-5591-0384",
    bankAccountHolder: "Siti Rahmah Binti Hassan",
  },
];

export const DEFAULT_SESSION_USER: SessionUser = DIRECTORY_ACCOUNTS[0];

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
