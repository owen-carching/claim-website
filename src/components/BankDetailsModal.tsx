"use client";

import React, { useState, useEffect } from "react";
import { X, Loader2, AlertCircle, Landmark } from "lucide-react";
import { MALAYSIAN_BANKS } from "@/lib/accounts";
import { User } from "@/lib/types";

interface BankDetailsModalProps {
  isOpen: boolean;
  user: User;
  onClose: () => void;
  onSaved: (updatedUser: User) => void;
}

export function BankDetailsModal({
  isOpen,
  user,
  onClose,
  onSaved,
}: BankDetailsModalProps) {
  const [bankName, setBankName] = useState(user.bankName || "Maybank");
  const [bankAccountNumber, setBankAccountNumber] = useState(
    user.bankAccountNumber || ""
  );
  const [bankAccountHolder, setBankAccountHolder] = useState(
    user.bankAccountHolder || user.name
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setBankName(user.bankName || "Maybank");
      setBankAccountNumber(user.bankAccountNumber || "");
      setBankAccountHolder(user.bankAccountHolder || user.name);
      setError(null);
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!bankName.trim() || !bankAccountNumber.trim()) {
      setError("Please select a bank and enter your account number.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/users/bank-details", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetEmail: user.email,
          targetName: user.name,
          bankName: bankName.trim(),
          bankAccountNumber: bankAccountNumber.trim(),
          bankAccountHolder: bankAccountHolder.trim() || user.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.message || data.error || "Failed to update bank details."
        );
      }
      onSaved(data.user || data.data);
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not save bank details."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 overflow-y-auto">
      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Landmark className="h-4 w-4 text-slate-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Payout Bank Details{user.name ? ` — ${user.name}` : ""}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit}>
          <div className="p-6 space-y-4">
            <p className="text-xs text-slate-500">
              Reimbursements for <strong>{user.name}</strong> will be credited
              to this bank account.
            </p>

            {error && (
              <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="bank-name"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Bank Name <span className="text-red-600">*</span>
              </label>
              <select
                id="bank-name"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                {MALAYSIAN_BANKS.map((bank) => (
                  <option key={bank} value={bank}>
                    {bank}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bank-account-number"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Account Number <span className="text-red-600">*</span>
              </label>
              <input
                id="bank-account-number"
                type="text"
                required
                value={bankAccountNumber}
                onChange={(e) => setBankAccountNumber(e.target.value)}
                placeholder="e.g., 1140-8823-4910"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="bank-account-holder"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Account Holder Name
              </label>
              <input
                id="bank-account-holder"
                type="text"
                value={bankAccountHolder}
                onChange={(e) => setBankAccountHolder(e.target.value)}
                placeholder="Full name as on bank account"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-xs font-medium text-white shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Bank Details"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
