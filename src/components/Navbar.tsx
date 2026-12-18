"use client";

import React from "react";
import { ReceiptText } from "lucide-react";

const DEFAULT_RATE = Number(process.env.NEXT_PUBLIC_DEFAULT_KM_RATE) || 0.6;

export function Navbar() {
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
              All Employee Claims
            </span>
          </nav>
        </div>

        {/* Right: Policy Rate */}
        <div className="flex items-center gap-3">
          <span className="inline-block text-xs text-slate-500 bg-slate-100 border border-slate-200 rounded px-2.5 py-1 tabular-nums">
            Mileage rate: RM {DEFAULT_RATE.toFixed(2)}/km
          </span>
        </div>
      </div>
    </header>
  );
}
