import { Role, User } from "./types";

export interface SessionUser {
  name: string;
  email: string;
  role: Role;
  empCode: string;
  department: string;
}

export const DIRECTORY_ACCOUNTS: SessionUser[] = [
  {
    name: "Ahmad Faiz",
    email: "ahmad.faiz@company.com.my",
    role: "EMPLOYEE",
    empCode: "EMP-0142",
    department: "Operations",
  },
  {
    name: "Nurul Aisyah",
    email: "nurul.aisyah@company.com.my",
    role: "EMPLOYEE",
    empCode: "EMP-0189",
    department: "Sales",
  },
  {
    name: "Daniel Lim",
    email: "daniel.lim@company.com.my",
    role: "MANAGER",
    empCode: "MGR-0024",
    department: "Engineering",
  },
  {
    name: "Siti Rahmah",
    email: "siti.rahmah@company.com.my",
    role: "FINANCE",
    empCode: "FIN-0008",
    department: "Finance",
  },
];

export const DEFAULT_SESSION_USER: SessionUser = DIRECTORY_ACCOUNTS[0];

export function toClientUser(session: SessionUser, dbId?: string): User {
  return {
    id: dbId || session.email,
    name: session.name,
    email: session.email,
    role: session.role,
    empCode: session.empCode,
    department: session.department,
  };
}
