"use client";

import React from "react";
import { KpiSummary } from "@/lib/types";

interface KpiCardsProps {
  kpis: KpiSummary;
}

export function KpiCards({ kpis }: KpiCardsProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-sm grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
      {/* Total Claim Amount */}
      <div className="p-4 sm:p-5">
        <p className="text-xs font-medium text-slate-500">Total Claimed</p>
        <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums tracking-tight">
          RM{" "}
          {kpis.totalClaimAmount.toLocaleString("en-MY", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Across {kpis.totalSubmissions}{" "}
          {kpis.totalSubmissions === 1 ? "submission" : "submissions"}
        </p>
      </div>

      {/* Pending / Draft */}
      <div className="p-4 sm:p-5">
        <p className="text-xs font-medium text-slate-500">Pending Review</p>
        <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums tracking-tight">
          {kpis.pendingCount}
        </p>
        <p className="mt-1 text-xs text-slate-500">Draft &amp; submitted items</p>
      </div>

      {/* Approved */}
      <div className="p-4 sm:p-5">
        <p className="text-xs font-medium text-slate-500">Approved</p>
        <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums tracking-tight">
          {kpis.approvedCount}
        </p>
        <p className="mt-1 text-xs text-slate-500">Verified for reimbursement</p>
      </div>

      {/* Total Mileage */}
      <div className="p-4 sm:p-5">
        <p className="text-xs font-medium text-slate-500">Total Mileage</p>
        <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums tracking-tight">
          {kpis.totalMileageKm.toLocaleString("en-MY", {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          })}{" "}
          <span className="text-sm font-normal text-slate-500">km</span>
        </p>
        <p className="mt-1 text-xs text-slate-500">Travel distance logged</p>
      </div>
    </div>
  );
}
