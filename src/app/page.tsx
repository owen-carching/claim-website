"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Plus,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { LoginView } from "@/components/LoginView";
import { KpiCards } from "@/components/KpiCards";
import { ClaimsTable } from "@/components/ClaimsTable";
import { ClaimFormModal } from "@/components/ClaimFormModal";
import { EvidencePreviewModal } from "@/components/EvidencePreviewModal";
import { BankDetailsModal } from "@/components/BankDetailsModal";
import {
  DEFAULT_SESSION_USER,
  DIRECTORY_ACCOUNTS,
  SessionUser,
  toClientUser,
} from "@/lib/accounts";
import {
  Attachment,
  ClaimItem,
  ClaimStatus,
  KpiSummary,
  User,
} from "@/lib/types";

const INITIAL_KPIS: KpiSummary = {
  totalClaimAmount: 0,
  totalMileageKm: 0,
  totalSubmissions: 0,
  pendingCount: 0,
  approvedCount: 0,
};

export default function Dashboard() {
  const [user, setUser] = useState<User | null>(
    toClientUser(DEFAULT_SESSION_USER)
  );
  const [accounts, setAccounts] = useState<SessionUser[]>(DIRECTORY_ACCOUNTS);
  const [authChecked, setAuthChecked] = useState(false);

  const [claims, setClaims] = useState<ClaimItem[]>([]);
  const [kpis, setKpis] = useState<KpiSummary>(INITIAL_KPIS);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [bankEditUser, setBankEditUser] = useState<User | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<Attachment | null>(
    null
  );
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [dbNotice, setDbNotice] = useState<string | null>(null);

  const showNotification = (type: "success" | "error", message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  const fetchClaims = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await fetch("/api/claims", { cache: "no-store" });
      if (res.status === 401) {
        setUser(null);
        setClaims([]);
        setKpis(INITIAL_KPIS);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setClaims(data.claims || []);
        if (data.kpis) setKpis(data.kpis);
        setDbNotice(null);
      } else {
        const errData = await res.json().catch(() => null);
        if (res.status === 503) {
          setDbNotice(
            errData?.message ||
              "PostgreSQL database connection is unavailable. Verify DATABASE_URL in .env."
          );
        }
      }
    } catch (err) {
      console.error("Failed to load claims:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.accounts) setAccounts(data.accounts);
        if (data.authenticated && data.user) {
          setUser(data.user);
        } else {
          setUser(null);
        }
      }
    } catch (err) {
      console.error("Session check error:", err);
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    if (user) {
      fetchClaims();
    }
  }, [user, fetchClaims]);

  const handleSwitchAccount = async (email: string) => {
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
      showNotification("success", `Signed in as ${data.user.name}.`);
    } else {
      showNotification("error", "Could not switch account.");
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setUser(null);
    setClaims([]);
    setKpis(INITIAL_KPIS);
  };

  const handleStatusChange = async (
    id: string,
    status: ClaimStatus,
    rejectionReason?: string
  ) => {
    try {
      const res = await fetch(`/api/claims/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, rejectionReason }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.kpis) setKpis(data.kpis);
        setClaims((prev) =>
          prev.map((c) =>
            c.id === id
              ? data.claim || {
                  ...c,
                  status,
                  rejectionReason:
                    status === "REJECTED" ? rejectionReason ?? null : null,
                }
              : c
          )
        );
        showNotification("success", `Claim marked as ${status.toLowerCase()}.`);
      } else {
        const errData = await res.json().catch(() => null);
        showNotification(
          "error",
          errData?.message || errData?.error || "Could not update claim status."
        );
      }
    } catch {
      showNotification("error", "Network error updating claim status.");
    }
  };

  const handleDeleteClaim = async (id: string) => {
    if (!confirm("Delete this claim item?")) return;
    try {
      const res = await fetch(`/api/claims/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const data = await res.json();
        if (data.kpis) setKpis(data.kpis);
        setClaims((prev) => prev.filter((c) => c.id !== id));
        showNotification("success", "Claim item deleted.");
      } else {
        const errData = await res.json().catch(() => null);
        showNotification("error", errData?.error || "Failed to delete claim.");
      }
    } catch {
      showNotification("error", "Network error deleting claim.");
    }
  };

  const handleExportCsv = () => {
    if (claims.length === 0) return;
    const headers = [
      "Date",
      "Employee",
      "Bank Name",
      "Bank Account",
      "Category",
      "Description",
      "Origin",
      "Destination",
      "Distance (KM)",
      "Round Trip",
      "Amount (RM)",
      "Status",
      "Reason",
    ];
    const rows = claims.map((c) => [
      c.date,
      `"${(c.userName || user?.name || "").replace(/"/g, '""')}"`,
      `"${(c.userBankName || "").replace(/"/g, '""')}"`,
      `"${(c.userBankAccountNumber || "").replace(/"/g, '""')}"`,
      c.category,
      `"${(c.title || "").replace(/"/g, '""')}"`,
      `"${(c.originName || "").replace(/"/g, '""')}"`,
      `"${(c.destName || "").replace(/"/g, '""')}"`,
      c.distanceKm ?? "",
      c.isRoundTrip ? "Yes" : "No",
      c.amount.toFixed(2),
      c.status || "SUBMITTED",
      `"${(c.notes || "").replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `expense-claims-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Show corporate login screen when signed out
  if (authChecked && !user) {
    return (
      <LoginView
        accounts={accounts}
        onAuthenticated={(loggedInUser) => {
          setUser(loggedInUser);
          fetchSession();
          showNotification("success", `Signed in as ${loggedInUser.name}.`);
        }}
      />
    );
  }

  const activeUser = user || toClientUser(DEFAULT_SESSION_USER);
  const isReviewer =
    activeUser.role === "MANAGER" || activeUser.role === "FINANCE";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Navbar
        user={activeUser}
        accounts={accounts}
        onSwitchAccount={handleSwitchAccount}
        onOpenBankDetails={() => setIsBankModalOpen(true)}
        onSignInAnother={handleSignOut}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Toast Notification */}
        {notification && (
          <div
            className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md border shadow-md flex items-center gap-2 text-xs font-medium ${
              notification.type === "success"
                ? "bg-white border-slate-200 text-slate-800"
                : "bg-red-50 border-red-200 text-red-800"
            }`}
          >
            {notification.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
            )}
            <span>{notification.message}</span>
          </div>
        )}

        {/* Database Offline Alert */}
        {dbNotice && (
          <div className="px-4 py-3 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <span className="font-semibold">Database not connected: </span>
                <span className="text-amber-800">{dbNotice}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={fetchClaims}
              className="px-2.5 py-1 rounded border border-amber-300 bg-white hover:bg-amber-100/50 text-amber-900 font-medium shrink-0 transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              {isReviewer ? "Team Expense Claims" : "Expense Claims"}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={claims.length === 0}
              className="px-3 py-2 rounded-md bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={fetchClaims}
              disabled={isLoading}
              className="p-2 rounded-md bg-white border border-slate-300 hover:bg-slate-50 text-slate-600 transition-colors"
              title="Refresh claims"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  isLoading ? "animate-spin text-blue-600" : ""
                }`}
              />
            </button>

            <button
              id="new-claim-btn"
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="px-3.5 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium shadow-sm inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              New Claim
            </button>
          </div>
        </div>

        {/* Summary Metrics */}
        <section aria-label="Claims Summary">
          <KpiCards kpis={kpis} />
        </section>

        {/* Claims Register */}
        <section aria-label="Claims Register">
          <ClaimsTable
            claims={claims}
            userRole={activeUser.role}
            onPreviewAttachment={(att) => setPreviewAttachment(att)}
            onStatusChange={handleStatusChange}
            onDeleteClaim={handleDeleteClaim}
            onNewClaim={() => setIsModalOpen(true)}
            onEditWorkerBank={(worker) => {
              setBankEditUser({
                id: worker.email,
                name: worker.name,
                email: worker.email,
                role: "EMPLOYEE",
                bankName: worker.bankName ?? null,
                bankAccountNumber: worker.bankAccountNumber ?? null,
                bankAccountHolder: worker.bankAccountHolder ?? worker.name,
              });
              setIsBankModalOpen(true);
            }}
          />
        </section>
      </main>

      {/* Claim Creation Modal */}
      <ClaimFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => {
          fetchClaims();
          showNotification("success", "Expense claim submitted.");
        }}
      />

      {/* Receipt Preview Modal */}
      <EvidencePreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />

      {/* Payout Bank Details Modal */}
      <BankDetailsModal
        isOpen={isBankModalOpen}
        user={bankEditUser || activeUser}
        onClose={() => {
          setIsBankModalOpen(false);
          setBankEditUser(null);
        }}
        onSaved={(updatedUser) => {
          if (
            updatedUser.email.toLowerCase() === activeUser.email.toLowerCase()
          ) {
            setUser(updatedUser);
          }
          fetchSession();
          fetchClaims();
          showNotification(
            "success",
            `Updated bank details for ${updatedUser.name}.`
          );
        }}
      />

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Payback Expense Management</span>
          <span>
            Signed in as {activeUser.name} ({activeUser.email})
          </span>
        </div>
      </footer>
    </div>
  );
}
