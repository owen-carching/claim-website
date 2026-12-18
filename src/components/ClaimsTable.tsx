"use client";

import React, { useState, useMemo, useEffect } from "react";
import { Paperclip, Trash2, Search, ChevronDown, ChevronRight, Plus, X, FileText } from "lucide-react";
import {
  Attachment,
  ClaimCategory,
  ClaimItem,
  ClaimStatus,
  Role,
} from "@/lib/types";

interface ClaimsTableProps {
  claims: ClaimItem[];
  userRole: Role;
  onPreviewAttachment: (attachment: Attachment) => void;
  onStatusChange: (
    id: string,
    status: ClaimStatus,
    rejectionReason?: string
  ) => void;
  onDeleteClaim: (id: string) => void;
  onNewClaim?: () => void;
  onEditWorkerBank?: (worker: {
    email: string;
    name: string;
    bankName?: string | null;
    bankAccountNumber?: string | null;
    bankAccountHolder?: string | null;
  }) => void;
}

const CATEGORY_LABELS: Record<ClaimCategory, string> = {
  MILEAGE: "Mileage",
  PARKING: "Parking",
  TOLL: "Toll",
  MEALS: "Meals",
  LODGING: "Lodging",
  OTHER: "Other",
};

const STATUS_BADGE: Record<
  ClaimStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  SUBMITTED: {
    label: "Submitted",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  APPROVED: {
    label: "Approved",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  REJECTED: {
    label: "Rejected",
    badgeClass: "bg-red-50 text-red-800 border-red-200",
    dotClass: "bg-red-500",
  },
  PAID: {
    label: "Paid",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
    dotClass: "bg-blue-500",
  },
};

const STATUS_TABS: { id: string; label: string }[] = [
  { id: "ALL", label: "All Claims" },
  { id: "SUBMITTED", label: "Submitted" },
  { id: "APPROVED", label: "Approved" },
  { id: "PAID", label: "Paid" },
  { id: "REJECTED", label: "Rejected" },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function ClaimsTable({
  claims,
  userRole,
  onPreviewAttachment,
  onStatusChange,
  onDeleteClaim,
  onNewClaim,
  onEditWorkerBank,
}: ClaimsTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [filterWorker, setFilterWorker] = useState<string>("ALL");
  const [groupByWorker, setGroupByWorker] = useState<boolean>(true);
  const [collapsedWorkers, setCollapsedWorkers] = useState<Record<string, boolean>>({});
  const [rejectTarget, setRejectTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  const isReviewer = userRole === "MANAGER" || userRole === "FINANCE";

  useEffect(() => {
    setFilterWorker("ALL");
    setCollapsedWorkers({});
  }, [userRole]);

  // Unique workers list for Manager/Finance filter dropdown (sorted A-Z)
  const workers = useMemo(() => {
    const map = new Map<string, { email: string; name: string }>();
    for (const c of claims) {
      const email = (c.userEmail || "unknown").toLowerCase();
      const name = c.userName || c.userEmail || "Employee";
      if (!map.has(email)) {
        map.set(email, { email, name });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [claims]);

  const filteredClaims = useMemo(() => {
    return claims.filter((claim) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        claim.title.toLowerCase().includes(q) ||
        (claim.originName && claim.originName.toLowerCase().includes(q)) ||
        (claim.destName && claim.destName.toLowerCase().includes(q)) ||
        (claim.notes && claim.notes.toLowerCase().includes(q)) ||
        (claim.userName && claim.userName.toLowerCase().includes(q)) ||
        (claim.userEmail && claim.userEmail.toLowerCase().includes(q));

      const matchesCategory =
        filterCategory === "ALL" || claim.category === filterCategory;

      const matchesStatus =
        filterStatus === "ALL" || (claim.status || "SUBMITTED") === filterStatus;

      const matchesWorker =
        !isReviewer ||
        filterWorker === "ALL" ||
        (claim.userEmail || "unknown").toLowerCase() === filterWorker;

      return matchesSearch && matchesCategory && matchesStatus && matchesWorker;
    });
  }, [claims, searchTerm, filterCategory, filterStatus, filterWorker, isReviewer]);

  // Group filtered claims by worker (sorted A-Z by worker name)
  const groupedByWorker = useMemo(() => {
    const groups = new Map<
      string,
      {
        email: string;
        name: string;
        bankName?: string | null;
        bankAccountNumber?: string | null;
        bankAccountHolder?: string | null;
        items: ClaimItem[];
        totalAmount: number;
        totalKm: number;
        pendingCount: number;
      }
    >();

    for (const claim of filteredClaims) {
      const email = (claim.userEmail || "unknown").toLowerCase();
      const name = claim.userName || claim.userEmail || "Employee";
      let group = groups.get(email);
      if (!group) {
        group = {
          email,
          name,
          bankName: claim.userBankName,
          bankAccountNumber: claim.userBankAccountNumber,
          bankAccountHolder: claim.userBankAccountHolder,
          items: [],
          totalAmount: 0,
          totalKm: 0,
          pendingCount: 0,
        };
        groups.set(email, group);
      }
      group.items.push(claim);
      if (claim.status !== "REJECTED") {
        group.totalAmount += claim.amount || 0;
      }
      group.totalKm += claim.distanceKm || 0;
      if (claim.status === "SUBMITTED") {
        group.pendingCount += 1;
      }
    }

    return Array.from(groups.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [filteredClaims]);

  const filteredTotal = filteredClaims.reduce(
    (sum, item) => sum + (item.status === "REJECTED" ? 0 : item.amount || 0),
    0
  );

  const countByStatus = (statusId: string) => {
    const base =
      isReviewer && filterWorker !== "ALL"
        ? claims.filter(
            (c) => (c.userEmail || "unknown").toLowerCase() === filterWorker
          )
        : claims;
    if (statusId === "ALL") return base.length;
    return base.filter((c) => (c.status || "SUBMITTED") === statusId).length;
  };

  const toggleWorkerCollapse = (email: string) => {
    setCollapsedWorkers((prev) => ({ ...prev, [email]: !prev[email] }));
  };

  const renderClaimRow = (claim: ClaimItem, showEmployeeCol: boolean) => {
    const currentStatus = claim.status || "SUBMITTED";
    const statusInfo = STATUS_BADGE[currentStatus] || STATUS_BADGE.SUBMITTED;
    const categoryLabel =
      claim.categoryName || CATEGORY_LABELS[claim.category] || claim.category;
    const canUpdateStatus = userRole === "FINANCE";
    const canDeleteClaim =
      userRole === "FINANCE" || currentStatus === "SUBMITTED";

    return (
      <tr key={claim.id} className="hover:bg-slate-50/80 transition-colors">
        <td className="py-3 px-4 whitespace-nowrap text-slate-600 tabular-nums align-top">
          {claim.date}
        </td>

        {showEmployeeCol && (
          <td className="py-3 px-4 whitespace-nowrap align-top">
            <p className="font-medium text-slate-900">
              {claim.userName || "Employee"}
            </p>
            {claim.userEmail && (
              <p className="text-[11px] text-slate-500">{claim.userEmail}</p>
            )}
            {claim.userBankName && claim.userBankAccountNumber && (
              <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                {claim.userBankName} &middot; {claim.userBankAccountNumber}
              </p>
            )}
          </td>
        )}

        <td className="py-3 px-4 min-w-[220px] align-top">
          <p className="font-medium text-slate-900">{claim.title}</p>
          {claim.category === "MILEAGE" &&
            (claim.originName || claim.destName) && (
              <p className="mt-0.5 text-xs text-slate-500">
                {claim.originName || "Origin"} &rarr;{" "}
                {claim.destName || "Destination"}
              </p>
            )}
          {claim.notes && (
            <p className="mt-0.5 text-xs text-slate-500">
              <span className="text-slate-400">Reason:</span> {claim.notes}
            </p>
          )}
        </td>

        <td className="py-3 px-4 whitespace-nowrap align-top">
          <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-medium">
            {categoryLabel}
          </span>
        </td>

        <td className="py-3 px-4 whitespace-nowrap tabular-nums text-slate-700 align-top">
          {claim.distanceKm ? (
            <div>
              <span>{claim.distanceKm.toFixed(1)} km</span>
              {claim.isRoundTrip && (
                <span className="ml-1.5 text-[11px] text-slate-500">
                  (2-way)
                </span>
              )}
            </div>
          ) : (
            <span className="text-slate-400">&mdash;</span>
          )}
        </td>

        <td className="py-3 px-4 whitespace-nowrap align-top">
          {claim.attachments && claim.attachments.length > 0 ? (() => {
            const att = claim.attachments[0];
            const isPdf =
              att.fileType === "application/pdf" ||
              att.fileName.toLowerCase().endsWith(".pdf");
            return (
              <button
                type="button"
                data-testid="preview-evidence-btn"
                onClick={() => onPreviewAttachment(att)}
                className="group inline-flex items-center gap-2 text-left text-blue-600 hover:text-blue-800 font-medium"
                title={`Preview ${att.fileName}`}
              >
                {isPdf ? (
                  <span className="h-8 w-8 rounded border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 text-slate-500 group-hover:border-blue-300">
                    <FileText className="h-4 w-4" />
                  </span>
                ) : (
                  <span className="h-8 w-8 rounded border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0 group-hover:border-blue-300">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={att.fileUrl}
                      alt={att.fileName}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                        const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                        if (fallback) fallback.style.display = "inline-flex";
                      }}
                      className="h-full w-full object-cover"
                    />
                    <Paperclip className="h-3.5 w-3.5 text-slate-400 hidden" />
                  </span>
                )}
                <span className="truncate max-w-[110px] group-hover:underline">
                  {att.fileName}
                </span>
              </button>
            );
          })() : (
            <span className="text-slate-400">&mdash;</span>
          )}
        </td>

        <td className="py-3 px-4 whitespace-nowrap align-top">
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium ${statusInfo.badgeClass}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotClass}`}
            />
            {statusInfo.label}
          </span>
          {currentStatus === "REJECTED" && claim.rejectionReason && (
            <p
              className="mt-1 text-[11px] text-red-600/90 max-w-[180px] whitespace-normal leading-snug"
              title={claim.rejectionReason}
            >
              ({claim.rejectionReason})
            </p>
          )}
        </td>

        {isReviewer && (
          <td className="py-3 px-4 whitespace-nowrap align-top">
            {claim.userBankName && claim.userBankAccountNumber ? (
              <div>
                <p className="font-medium text-slate-900">
                  {claim.userBankName}
                </p>
                <p className="text-[11px] text-slate-600 tabular-nums">
                  {claim.userBankAccountNumber}
                </p>
                {claim.userBankAccountHolder && (
                  <p className="text-[11px] text-slate-400 truncate max-w-[160px]">
                    {claim.userBankAccountHolder}
                  </p>
                )}
              </div>
            ) : (
              <span className="text-slate-400">Not set</span>
            )}
          </td>
        )}

        <td className="py-3 px-4 whitespace-nowrap text-right align-top">
          <span className="font-semibold text-slate-900 tabular-nums">
            {claim.amount.toLocaleString("en-MY", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
        </td>

        <td className="py-3 px-4 whitespace-nowrap text-right align-top">
          <div className="inline-flex items-center justify-end gap-1.5">
            {canUpdateStatus ? (
              <select
                aria-label="Update status"
                value={currentStatus}
                onChange={(e) => {
                  const nextStatus = e.target.value as ClaimStatus;
                  if (nextStatus === "REJECTED") {
                    setRejectTarget({ id: claim.id, title: claim.title });
                    setRejectReasonInput(claim.rejectionReason || "");
                    setRejectError(null);
                  } else {
                    onStatusChange(claim.id, nextStatus);
                  }
                }}
                className="bg-white hover:bg-slate-50 text-slate-700 text-xs px-2 py-1 rounded border border-slate-300 focus:outline-none focus:border-blue-600 cursor-pointer"
              >
                <option value="SUBMITTED">Submitted</option>
                <option value="APPROVED">Approve</option>
                <option value="PAID">Mark Paid</option>
                <option value="REJECTED">Reject</option>
              </select>
            ) : null}

            {canDeleteClaim ? (
              <button
                type="button"
                onClick={() => onDeleteClaim(claim.id)}
                className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                title="Delete claim"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </td>
      </tr>
    );
  };

  const renderEmptyState = () => (
    <div className="py-12 px-4 text-center">
      <p className="text-sm font-medium text-slate-700">
        No expense claims found
      </p>
      <p className="text-xs text-slate-500 mt-1">
        {claims.length === 0
          ? "Get started by submitting your first expense or mileage claim."
          : "Try adjusting your search or filter criteria."}
      </p>
      {claims.length === 0 && onNewClaim && (
        <button
          type="button"
          onClick={onNewClaim}
          className="mt-4 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm hover:shadow active:scale-[0.98] inline-flex items-center gap-1.5 transition-all"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Submit Your First Claim
        </button>
      )}
    </div>
  );

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
      {/* Status Tabs & Filter Controls */}
      <div className="border-b border-slate-200 px-4 pt-2 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        {/* Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto -mb-px">
          {STATUS_TABS.map((tab) => {
            const isActive = filterStatus === tab.id;
            const count = countByStatus(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id)}
                className={`px-3 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                  isActive
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[11px] tabular-nums ${
                    isActive
                      ? "bg-blue-50 text-blue-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search, Worker Filter, Category Filter, and Group Toggle */}
        <div className="flex flex-wrap items-center gap-2 pb-2 xl:pb-1.5">
          <div className="relative flex-1 min-w-[180px] sm:w-56">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                isReviewer
                  ? "Search worker, description, route..."
                  : "Search description or route..."
              }
              className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          {isReviewer && (
            <select
              aria-label="Filter by worker"
              value={filterWorker}
              onChange={(e) => setFilterWorker(e.target.value)}
              className="py-1.5 px-2.5 bg-white border border-slate-300 rounded-md text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 cursor-pointer"
            >
              <option value="ALL">All Workers ({workers.length})</option>
              {workers.map((w) => (
                <option key={w.email} value={w.email}>
                  {w.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by category"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="py-1.5 px-2.5 bg-white border border-slate-300 rounded-md text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 cursor-pointer"
          >
            <option value="ALL">All Categories</option>
            <option value="MILEAGE">Mileage</option>
            <option value="PARKING">Parking</option>
            <option value="TOLL">Toll</option>
            <option value="MEALS">Meals</option>
            <option value="LODGING">Lodging</option>
            <option value="OTHER">Other</option>
          </select>

          {isReviewer && (
            <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setGroupByWorker(true)}
                className={`px-2.5 py-1 rounded transition-colors ${
                  groupByWorker
                    ? "bg-white text-slate-900 font-medium shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                By Worker
              </button>
              <button
                type="button"
                onClick={() => setGroupByWorker(false)}
                className={`px-2.5 py-1 rounded transition-colors ${
                  !groupByWorker
                    ? "bg-white text-slate-900 font-medium shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All Rows
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Content: Grouped by Worker (Manager/Finance) OR Flat Table */}
      {isReviewer && groupByWorker ? (
        groupedByWorker.length === 0 ? (
          renderEmptyState()
        ) : (
          <div className="divide-y divide-slate-200">
            {groupedByWorker.map((group) => {
              const isCollapsed = Boolean(collapsedWorkers[group.email]);
              return (
                <div key={group.email}>
                  {/* Worker Group Header */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleWorkerCollapse(group.email)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleWorkerCollapse(group.email);
                      }
                    }}
                    className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100/80 transition-colors flex flex-wrap items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                      )}
                      <div className="h-7 w-7 rounded-full bg-white border border-slate-300 flex items-center justify-center text-slate-700 font-semibold text-xs shrink-0">
                        {getInitials(group.name)}
                      </div>
                      <div className="min-w-0">
                        {onEditWorkerBank ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditWorkerBank({
                                email: group.email,
                                name: group.name,
                                bankName: group.bankName,
                                bankAccountNumber: group.bankAccountNumber,
                                bankAccountHolder: group.bankAccountHolder,
                              });
                            }}
                            title={`Edit ${group.name}'s bank details`}
                            className="text-xs font-semibold text-slate-900 hover:text-blue-600 hover:underline truncate block text-left"
                          >
                            {group.name}
                          </button>
                        ) : (
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {group.name}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500 truncate">
                          {group.email}
                          {group.bankName && group.bankAccountNumber ? (
                            <span className="ml-2 text-slate-600 tabular-nums">
                              &middot; {group.bankName} ({group.bankAccountNumber})
                            </span>
                          ) : null}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs">
                      <span className="text-slate-600 tabular-nums">
                        {group.items.length}{" "}
                        {group.items.length === 1 ? "claim" : "claims"}
                      </span>
                      {group.pendingCount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium tabular-nums">
                          {group.pendingCount} pending
                        </span>
                      )}
                      {group.totalKm > 0 && (
                        <span className="hidden sm:inline text-slate-600 tabular-nums">
                          {group.totalKm.toFixed(1)} km
                        </span>
                      )}
                      <span className="font-semibold text-slate-900 tabular-nums min-w-[85px] text-right">
                        RM{" "}
                        {group.totalAmount.toLocaleString("en-MY", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  </div>

                  {/* Worker's Claims Table */}
                  {!isCollapsed && (
                    <div className="overflow-x-auto border-t border-slate-200">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-white text-slate-500 font-medium">
                            <th className="py-2 px-4 whitespace-nowrap">Date</th>
                            <th className="py-2 px-4">Description</th>
                            <th className="py-2 px-4 whitespace-nowrap">Category</th>
                            <th className="py-2 px-4 whitespace-nowrap">Distance</th>
                            <th className="py-2 px-4 whitespace-nowrap">Receipt</th>
                            <th className="py-2 px-4 whitespace-nowrap">Status</th>
                            <th className="py-2 px-4 whitespace-nowrap">Bank Details</th>
                            <th className="py-2 px-4 whitespace-nowrap text-right">
                              Amount (RM)
                            </th>
                            <th className="py-2 px-4 whitespace-nowrap text-right">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {group.items.map((claim) =>
                            renderClaimRow(claim, false)
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                <th className="py-2.5 px-4 whitespace-nowrap">Date</th>
                {isReviewer && (
                  <th className="py-2.5 px-4 whitespace-nowrap">Employee</th>
                )}
                <th className="py-2.5 px-4">Description</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Category</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Distance</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Receipt</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                {isReviewer && (
                  <th className="py-2.5 px-4 whitespace-nowrap">
                    Bank Details
                  </th>
                )}
                <th className="py-2.5 px-4 whitespace-nowrap text-right">
                  Amount (RM)
                </th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredClaims.length === 0 ? (
                <tr>
                  <td colSpan={isReviewer ? 10 : 8}>
                    {renderEmptyState()}
                  </td>
                </tr>
              ) : (
                filteredClaims.map((claim) =>
                  renderClaimRow(claim, isReviewer)
                )
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Table Footer Summary */}
      <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 flex items-center justify-between text-xs text-slate-600">
        <span>
          Showing {filteredClaims.length} of {claims.length}{" "}
          {claims.length === 1 ? "record" : "records"}
          {isReviewer && groupByWorker && groupedByWorker.length > 0
            ? ` across ${groupedByWorker.length} ${
                groupedByWorker.length === 1 ? "worker" : "workers"
              }`
            : ""}
        </span>
        <span className="font-medium text-slate-900 tabular-nums">
          Subtotal: RM{" "}
          {filteredTotal.toLocaleString("en-MY", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </span>
      </div>

      {/* Rejection Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Reject Claim
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = rejectReasonInput.trim();
                if (!trimmed) {
                  setRejectError("Please enter a reason for rejecting this claim.");
                  return;
                }
                onStatusChange(rejectTarget.id, "REJECTED", trimmed);
                setRejectTarget(null);
              }}
            >
              <div className="p-5 space-y-3">
                <p className="text-xs text-slate-600">
                  Provide a reason for rejecting{" "}
                  <span className="font-medium text-slate-900">
                    {rejectTarget.title}
                  </span>
                  :
                </p>
                <textarea
                  rows={3}
                  autoFocus
                  value={rejectReasonInput}
                  onChange={(e) => {
                    setRejectReasonInput(e.target.value);
                    if (rejectError) setRejectError(null);
                  }}
                  placeholder="e.g., Missing receipt, duplicate submission, out of policy"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600/20 focus:border-red-600"
                />
                {rejectError && (
                  <p className="text-xs text-red-600">{rejectError}</p>
                )}
              </div>
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-3.5 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-xs font-semibold text-white shadow-sm transition-colors"
                >
                  Confirm Reject
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
