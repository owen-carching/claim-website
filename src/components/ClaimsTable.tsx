"use client";

import React, { useState } from "react";
import { Paperclip, Trash2, Search } from "lucide-react";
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
  onStatusChange: (id: string, status: ClaimStatus) => void;
  onDeleteClaim: (id: string) => void;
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
  DRAFT: {
    label: "Draft",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-400",
  },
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
};

const STATUS_TABS: { id: string; label: string }[] = [
  { id: "ALL", label: "All Claims" },
  { id: "SUBMITTED", label: "Submitted" },
  { id: "APPROVED", label: "Approved" },
  { id: "DRAFT", label: "Draft" },
  { id: "REJECTED", label: "Rejected" },
];

export function ClaimsTable({
  claims,
  userRole,
  onPreviewAttachment,
  onStatusChange,
  onDeleteClaim,
}: ClaimsTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");

  const isReviewer = userRole === "MANAGER" || userRole === "FINANCE";

  const filteredClaims = claims.filter((claim) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      claim.title.toLowerCase().includes(q) ||
      (claim.originName && claim.originName.toLowerCase().includes(q)) ||
      (claim.destName && claim.destName.toLowerCase().includes(q)) ||
      (claim.notes && claim.notes.toLowerCase().includes(q)) ||
      (claim.userName && claim.userName.toLowerCase().includes(q));

    const matchesCategory =
      filterCategory === "ALL" || claim.category === filterCategory;

    const matchesStatus =
      filterStatus === "ALL" || (claim.status || "DRAFT") === filterStatus;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const filteredTotal = filteredClaims.reduce(
    (sum, item) => sum + (item.amount || 0),
    0
  );

  const countByStatus = (statusId: string) => {
    if (statusId === "ALL") return claims.length;
    return claims.filter((c) => (c.status || "DRAFT") === statusId).length;
  };

  const colCount = isReviewer ? 9 : 8;

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
      {/* Status Tabs & Filter Controls */}
      <div className="border-b border-slate-200 px-4 pt-2 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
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

        {/* Search & Category Select */}
        <div className="flex items-center gap-2 pb-2 lg:pb-1.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                isReviewer
                  ? "Search employee, description, or route..."
                  : "Search description or route..."
              }
              className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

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
        </div>
      </div>

      {/* Table */}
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
                <td colSpan={colCount} className="py-12 px-4 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    No expense claims found
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {claims.length === 0
                      ? 'Click "New Claim" above to submit an expense or mileage claim.'
                      : "Try adjusting your search or filter criteria."}
                  </p>
                </td>
              </tr>
            ) : (
              filteredClaims.map((claim) => {
                const currentStatus = claim.status || "DRAFT";
                const statusInfo =
                  STATUS_BADGE[currentStatus] || STATUS_BADGE.DRAFT;
                const categoryLabel =
                  CATEGORY_LABELS[claim.category] || claim.category;
                const canEmployeeEditStatus =
                  currentStatus === "DRAFT" || currentStatus === "SUBMITTED";

                return (
                  <tr
                    key={claim.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    {/* Date */}
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600 tabular-nums align-top">
                      {claim.date}
                    </td>

                    {/* Employee (visible for Manager & Finance) */}
                    {isReviewer && (
                      <td className="py-3 px-4 whitespace-nowrap align-top">
                        <p className="font-medium text-slate-900">
                          {claim.userName || "Employee"}
                        </p>
                        {claim.userEmail && (
                          <p className="text-[11px] text-slate-500">
                            {claim.userEmail}
                          </p>
                        )}
                      </td>
                    )}

                    {/* Description & Route */}
                    <td className="py-3 px-4 min-w-[220px] align-top">
                      <p className="font-medium text-slate-900">
                        {claim.title}
                      </p>
                      {claim.category === "MILEAGE" &&
                        (claim.originName || claim.destName) && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            {claim.originName || "Origin"} &rarr;{" "}
                            {claim.destName || "Destination"}
                          </p>
                        )}
                      {claim.notes && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {claim.notes}
                        </p>
                      )}
                    </td>

                    {/* Category */}
                    <td className="py-3 px-4 whitespace-nowrap align-top">
                      <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-medium">
                        {categoryLabel}
                      </span>
                    </td>

                    {/* Distance */}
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

                    {/* Receipt */}
                    <td className="py-3 px-4 whitespace-nowrap align-top">
                      {claim.attachments && claim.attachments.length > 0 ? (
                        <button
                          type="button"
                          data-testid="preview-evidence-btn"
                          onClick={() =>
                            onPreviewAttachment(claim.attachments![0])
                          }
                          className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 hover:underline font-medium"
                        >
                          <Paperclip className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate max-w-[120px]">
                            {claim.attachments[0].fileName}
                          </span>
                        </button>
                      ) : (
                        <span className="text-slate-400">&mdash;</span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3 px-4 whitespace-nowrap align-top">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium ${statusInfo.badgeClass}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotClass}`}
                        />
                        {statusInfo.label}
                      </span>
                    </td>

                    {/* Amount */}
                    <td className="py-3 px-4 whitespace-nowrap text-right align-top">
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {claim.amount.toLocaleString("en-MY", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 whitespace-nowrap text-right align-top">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {isReviewer ? (
                          <select
                            aria-label="Update status"
                            value={currentStatus}
                            onChange={(e) =>
                              onStatusChange(
                                claim.id,
                                e.target.value as ClaimStatus
                              )
                            }
                            className="bg-white hover:bg-slate-50 text-slate-700 text-xs px-2 py-1 rounded border border-slate-300 focus:outline-none focus:border-blue-600 cursor-pointer"
                          >
                            <option value="DRAFT">Draft</option>
                            <option value="SUBMITTED">Submitted</option>
                            <option value="APPROVED">Approve</option>
                            <option value="REJECTED">Reject</option>
                          </select>
                        ) : canEmployeeEditStatus ? (
                          <select
                            aria-label="Update status"
                            value={currentStatus}
                            onChange={(e) =>
                              onStatusChange(
                                claim.id,
                                e.target.value as ClaimStatus
                              )
                            }
                            className="bg-white hover:bg-slate-50 text-slate-700 text-xs px-2 py-1 rounded border border-slate-300 focus:outline-none focus:border-blue-600 cursor-pointer"
                          >
                            <option value="DRAFT">Draft</option>
                            <option value="SUBMITTED">Submitted</option>
                          </select>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => onDeleteClaim(claim.id)}
                          className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                          title="Delete claim"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Table Footer Summary */}
      <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 flex items-center justify-between text-xs text-slate-600">
        <span>
          Showing {filteredClaims.length} of {claims.length}{" "}
          {claims.length === 1 ? "record" : "records"}
        </span>
        <span className="font-medium text-slate-900 tabular-nums">
          Subtotal: RM{" "}
          {filteredTotal.toLocaleString("en-MY", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </span>
      </div>
    </div>
  );
}
