"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  ReceiptText,
  ChevronDown,
  LogOut,
  UserPlus,
  Check,
  Loader2,
  Landmark,
} from "lucide-react";
import { SessionUser } from "@/lib/accounts";
import { Role, User } from "@/lib/types";

const DEFAULT_RATE = Number(process.env.NEXT_PUBLIC_DEFAULT_KM_RATE) || 0.6;

interface NavbarProps {
  user: User;
  accounts: SessionUser[];
  onSwitchAccount: (email: string) => Promise<void>;
  onOpenBankDetails: () => void;
  onSignInAnother: () => void;
  onSignOut: () => Promise<void>;
}

const ROLE_LABELS: Record<Role, string> = {
  EMPLOYEE: "Employee",
  MANAGER: "Manager",
  FINANCE: "Finance",
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Navbar({
  user,
  accounts,
  onSwitchAccount,
  onOpenBankDetails,
  onSignInAnother,
  onSignOut,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const handleSelectAccount = async (email: string) => {
    if (email.toLowerCase() === user.email.toLowerCase()) {
      setMenuOpen(false);
      return;
    }
    setBusyAction(email);
    try {
      await onSwitchAccount(email);
      setMenuOpen(false);
    } finally {
      setBusyAction(null);
    }
  };

  const handleLogoutClick = async () => {
    setBusyAction("logout");
    try {
      await onSignOut();
      setMenuOpen(false);
    } finally {
      setBusyAction(null);
    }
  };

  const isReviewer = user.role === "MANAGER" || user.role === "FINANCE";

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
        {/* Left: Brand & Primary Navigation */}
        <div className="flex items-center gap-8 h-full">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded bg-blue-600 flex items-center justify-center text-white">
              <ReceiptText className="h-4 w-4" />
            </div>
            <span className="font-semibold text-sm text-slate-900 tracking-tight">
              Payback
            </span>
            <span className="text-slate-300 text-sm">/</span>
            <span className="text-sm text-slate-600 font-medium">
              Claims &amp; Reimbursements
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 h-full text-sm">
            <span className="h-full inline-flex items-center border-b-2 border-blue-600 text-slate-900 font-medium px-0.5">
              {isReviewer ? "All Employee Claims" : "My Claims"}
            </span>
          </nav>
        </div>

        {/* Right: Policy Rate & Clickable Account Dropdown */}
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-block text-xs text-slate-500 bg-slate-100 border border-slate-200 rounded px-2.5 py-1 tabular-nums">
            Mileage rate: RM {DEFAULT_RATE.toFixed(2)}/km
          </span>

          <div
            className="relative pl-3 border-l border-slate-200"
            ref={menuRef}
          >
            <button
              id="account-menu-btn"
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2.5 px-2 py-1 rounded-md hover:bg-slate-100 transition-colors text-left"
            >
              <div className="h-7 w-7 rounded-full bg-slate-100 border border-slate-300 flex items-center justify-center text-slate-700 font-semibold text-xs shrink-0">
                {getInitials(user.name)}
              </div>
              <div className="hidden sm:block leading-tight">
                <p className="text-xs font-medium text-slate-900">
                  {user.name}
                </p>
                <p className="text-[11px] text-slate-500">
                  {user.empCode || "EMP"} &middot; {ROLE_LABELS[user.role]}
                </p>
              </div>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                  menuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {/* Account Dropdown Menu */}
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-72 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden z-50"
              >
                {/* Signed-in user details */}
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/60">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {user.name}
                    </p>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                      {ROLE_LABELS[user.role]}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {user.email}
                  </p>
                </div>

                {/* Switch Account list */}
                <div className="py-1.5 border-b border-slate-200">
                  <p className="px-4 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Switch Account
                  </p>
                  {accounts.map((acc) => {
                    const isCurrent =
                      acc.email.toLowerCase() === user.email.toLowerCase();
                    const isSwitching = busyAction === acc.email;

                    return (
                      <button
                        key={acc.email}
                        type="button"
                        role="menuitem"
                        disabled={Boolean(busyAction)}
                        onClick={() => handleSelectAccount(acc.email)}
                        className={`w-full px-4 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                          isCurrent
                            ? "bg-slate-50 text-slate-900 font-medium"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-6 w-6 rounded-full bg-slate-100 border border-slate-300 flex items-center justify-center text-[10px] font-semibold text-slate-700 shrink-0">
                            {getInitials(acc.name)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate leading-tight">{acc.name}</p>
                            <p className="text-[11px] text-slate-500 truncate leading-tight">
                              {ROLE_LABELS[acc.role]}
                            </p>
                          </div>
                        </div>
                        {isSwitching ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 shrink-0" />
                        ) : isCurrent ? (
                          <Check className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {/* Bank Details, Switch Account & Sign out */}
                <div className="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenBankDetails();
                    }}
                    className="w-full px-4 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <Landmark className="h-3.5 w-3.5 text-slate-500" />
                      <span>Payout bank details</span>
                    </span>
                    <span className="text-[11px] text-slate-400 truncate max-w-[100px]">
                      {user.bankName || "Not set"}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSignInAnother();
                    }}
                    className="w-full px-4 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-slate-500" />
                    <span>Sign in with another account...</span>
                  </button>

                  <button
                    id="sign-out-btn"
                    type="button"
                    role="menuitem"
                    disabled={busyAction === "logout"}
                    onClick={handleLogoutClick}
                    className="w-full px-4 py-2 text-left text-xs text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors"
                  >
                    {busyAction === "logout" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <LogOut className="h-3.5 w-3.5" />
                    )}
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
