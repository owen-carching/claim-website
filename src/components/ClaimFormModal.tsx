"use client";

import React, { useState } from "react";
import {
  X,
  Upload,
  FileText,
  Loader2,
  AlertCircle,
  Eye,
} from "lucide-react";
import { AddressAutocomplete } from "./AddressAutocomplete";
import {
  Attachment,
  ClaimCategory,
  DistanceCalculationResult,
  GeocodeResult,
} from "@/lib/types";

interface ClaimFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const CATEGORIES: { id: ClaimCategory; label: string }[] = [
  { id: "MILEAGE", label: "Mileage" },
  { id: "PARKING", label: "Parking" },
  { id: "TOLL", label: "Toll" },
  { id: "MEALS", label: "Meals" },
  { id: "LODGING", label: "Lodging" },
  { id: "OTHER", label: "Other" },
];

const DEFAULT_RATE = Number(process.env.NEXT_PUBLIC_DEFAULT_KM_RATE) || 0.6;

export function ClaimFormModal({
  isOpen,
  onClose,
  onSuccess,
}: ClaimFormModalProps) {
  const [category, setCategory] = useState<ClaimCategory>("MILEAGE");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [notes, setNotes] = useState("");
  const [customAmount, setCustomAmount] = useState<string>("");

  // Mileage specific fields
  const [originName, setOriginName] = useState("");
  const [originCoords, setOriginCoords] = useState<{
    lat: string;
    lon: string;
  } | null>(null);
  const [destName, setDestName] = useState("");
  const [destCoords, setDestCoords] = useState<{
    lat: string;
    lon: string;
  } | null>(null);
  const [isRoundTrip, setIsRoundTrip] = useState(false);
  const [isCalculatingDistance, setIsCalculatingDistance] = useState(false);
  const [distanceData, setDistanceData] =
    useState<DistanceCalculationResult | null>(null);
  const [calculationError, setCalculationError] = useState<string | null>(null);

  // File upload state
  const [isUploading, setIsUploading] = useState(false);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (!isOpen) return null;

  const triggerDistanceCalculation = async (
    oCoords = originCoords,
    dCoords = destCoords,
    roundTrip = isRoundTrip
  ) => {
    if (!oCoords || !dCoords) return;

    setIsCalculatingDistance(true);
    setCalculationError(null);

    try {
      const response = await fetch("/api/calculate-distance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originLng: dCoords ? oCoords.lon : null,
          originLat: oCoords.lat,
          destLng: dCoords.lon,
          destLat: dCoords.lat,
          isRoundTrip: roundTrip,
          ratePerKm: DEFAULT_RATE,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to calculate distance");
      }

      setDistanceData(data);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to calculate road route";
      console.error("Distance error:", err);
      setCalculationError(message);
    } finally {
      setIsCalculatingDistance(false);
    }
  };

  const handleOriginChange = (
    address: string,
    item?: GeocodeResult | null
  ) => {
    setOriginName(address);
    if (item) {
      const coords = { lat: item.lat, lon: item.lon };
      setOriginCoords(coords);
      if (destCoords) {
        triggerDistanceCalculation(coords, destCoords, isRoundTrip);
      }
    } else {
      setOriginCoords(null);
      setDistanceData(null);
    }
  };

  const handleDestChange = (address: string, item?: GeocodeResult | null) => {
    setDestName(address);
    if (item) {
      const coords = { lat: item.lat, lon: item.lon };
      setDestCoords(coords);
      if (originCoords) {
        triggerDistanceCalculation(originCoords, coords, isRoundTrip);
      }
    } else {
      setDestCoords(null);
      setDistanceData(null);
    }
  };

  const handleRoundTripToggle = (checked: boolean) => {
    setIsRoundTrip(checked);
    if (originCoords && destCoords) {
      triggerDistanceCalculation(originCoords, destCoords, checked);
    }
  };

  const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB limit
  const ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "application/pdf",
  ];

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);

    const ext = file.name.split(".").pop()?.toLowerCase();
    const isValidExt = ["jpg", "jpeg", "png", "pdf"].includes(ext || "");
    const isValidType = ALLOWED_MIME_TYPES.includes(file.type) || isValidExt;

    if (!isValidType) {
      setUploadError(
        "Invalid file format. Only JPG, PNG receipt images and PDF documents are supported."
      );
      e.target.value = "";
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      const sizeInMb = (file.size / (1024 * 1024)).toFixed(2);
      setUploadError(
        `Selected file is too large (${sizeInMb} MB). Maximum allowed upload size is 5.0 MB. Please compress or choose a smaller receipt file.`
      );
      e.target.value = "";
      return;
    }

    setIsUploading(true);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "File upload failed");
      }

      setPreviewFailed(false);
      setAttachment({
        id: data.file.id,
        claimItemId: "",
        fileName: data.file.fileName,
        fileUrl: data.file.fileUrl,
        fileType: data.file.fileType,
        fileSize: data.file.fileSize,
        createdAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Upload error";
      setUploadError(message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError("Please enter a description for this claim.");
      return;
    }

    let finalAmount = 0;
    if (category === "MILEAGE") {
      if (!distanceData || !distanceData.distanceKm) {
        setFormError(
          "Please select both origin and destination in Malaysia to calculate distance."
        );
        return;
      }
      finalAmount = distanceData.totalAmount;
    } else {
      finalAmount = parseFloat(customAmount);
      if (isNaN(finalAmount) || finalAmount <= 0) {
        setFormError("Please enter a valid expense amount in RM.");
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const payload = {
        category,
        title: title.trim(),
        date,
        originName: category === "MILEAGE" ? originName : null,
        destName: category === "MILEAGE" ? destName : null,
        distanceKm: category === "MILEAGE" ? distanceData?.distanceKm : null,
        ratePerKm: category === "MILEAGE" ? DEFAULT_RATE : null,
        isRoundTrip: category === "MILEAGE" ? isRoundTrip : false,
        amount: finalAmount,
        notes: notes.trim() || null,
        attachments: attachment ? [attachment] : [],
      };

      const res = await fetch("/api/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(
          result.message || result.error || "Failed to submit claim"
        );
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to submit claim";
      setFormError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 overflow-y-auto">
      <div className="relative w-full max-w-xl bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden my-8">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            New Expense Claim
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit}>
          <div className="p-6 space-y-4">
            {formError && (
              <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {/* Category Segmented Buttons */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Category <span className="text-red-600">*</span>
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {CATEGORIES.map((cat) => {
                  const isSelected = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setCategory(cat.id);
                        setFormError(null);
                      }}
                      className={`py-2 px-2.5 rounded-md text-xs font-medium border transition-colors ${
                        isSelected
                          ? "bg-blue-50 border-blue-600 text-blue-700"
                          : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Description & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="title"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Description <span className="text-red-600">*</span>
                </label>
                <input
                  id="title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Client meeting at Mid Valley"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label
                  htmlFor="date"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Expense Date <span className="text-red-600">*</span>
                </label>
                <input
                  id="date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            {/* Mileage Fields vs Standard Amount */}
            {category === "MILEAGE" ? (
              <div className="p-4 rounded-md bg-slate-50 border border-slate-200 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Route &amp; Mileage Calculation
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    Standard Rate: RM {DEFAULT_RATE.toFixed(2)} / km
                  </span>
                </div>

                <AddressAutocomplete
                  id="origin"
                  label="Origin"
                  placeholder="Enter starting address in Malaysia"
                  value={originName}
                  onChange={handleOriginChange}
                  required
                />

                <AddressAutocomplete
                  id="destination"
                  label="Destination"
                  placeholder="Enter destination address in Malaysia"
                  value={destName}
                  onChange={handleDestChange}
                  required
                />

                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-slate-700 select-none">
                    <input
                      type="checkbox"
                      checked={isRoundTrip}
                      onChange={(e) => handleRoundTripToggle(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                    <span>Round trip (return journey &times; 2)</span>
                  </label>

                  {originCoords && destCoords && (
                    <button
                      type="button"
                      onClick={() => triggerDistanceCalculation()}
                      disabled={isCalculatingDistance}
                      className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                    >
                      Recalculate
                    </button>
                  )}
                </div>

                {/* Calculation Result */}
                {isCalculatingDistance ? (
                  <div className="p-3 rounded-md bg-white border border-slate-200 flex items-center gap-2 text-xs text-slate-600">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                    Calculating driving distance...
                  </div>
                ) : distanceData ? (
                  <div className="p-3 rounded-md bg-white border border-slate-200 text-xs space-y-1.5">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>
                        {distanceData.isRoundTrip
                          ? "Two-Way Route"
                          : "One-Way Route"}
                      </span>
                      <span className="tabular-nums">
                        One-way: {distanceData.oneWayDistanceKm} KM
                        {distanceData.isRoundTrip && (
                          <span>
                            {" "}
                            &bull; Total: <strong>{distanceData.distanceKm} KM</strong>
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-slate-500 tabular-nums">
                        {distanceData.distanceKm} km &times; RM{" "}
                        {DEFAULT_RATE.toFixed(2)}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 tabular-nums">
                        RM {distanceData.totalAmount.toFixed(2)}
                      </span>
                    </div>
                  </div>
                ) : calculationError ? (
                  <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                    {calculationError}
                  </div>
                ) : null}
              </div>
            ) : (
              <div>
                <label
                  htmlFor="amount"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Amount (RM) <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500 text-sm">
                    RM
                  </div>
                  <input
                    id="amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full pl-10 pr-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>
            )}

            {/* Notes */}
            <div>
              <label
                htmlFor="notes"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Remarks / Reference No.{" "}
                <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <textarea
                id="notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Receipt number, client name, or additional remarks"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            {/* Supporting Receipt */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Supporting Receipt
              </label>
              {attachment ? (() => {
                const isImage =
                  attachment.fileType.startsWith("image/") ||
                  /\.(jpe?g|png|webp|gif)$/i.test(attachment.fileName) ||
                  /\.(jpe?g|png|webp|gif)$/i.test(attachment.fileUrl);

                return (
                  <div className="px-3 py-2.5 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-3 truncate mr-3">
                      {isImage && !previewFailed ? (
                        <div className="h-10 w-10 rounded border border-slate-200 bg-white overflow-hidden shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={attachment.fileUrl}
                            alt={attachment.fileName}
                            onError={() => setPreviewFailed(true)}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="h-10 w-10 rounded border border-slate-200 bg-white flex items-center justify-center shrink-0">
                          <FileText className="h-4 w-4 text-slate-500" />
                        </div>
                      )}
                      <div className="truncate">
                        <p className="text-xs font-medium text-slate-900 truncate">
                          {attachment.fileName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {Math.round(attachment.fileSize / 1024)} KB
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={attachment.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 text-slate-500 hover:text-blue-600 rounded transition-colors"
                        title="View uploaded file"
                      >
                        <Eye className="h-4 w-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachment(null);
                          setPreviewFailed(false);
                        }}
                        className="p-1 text-slate-500 hover:text-red-600 rounded transition-colors"
                        title="Remove file"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })() : (
                <div className="relative border border-dashed border-slate-300 hover:border-slate-400 rounded-md px-4 py-4 text-center cursor-pointer transition-colors bg-slate-50/50">
                  <input
                    type="file"
                    id="evidence-file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    onChange={handleFileUpload}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                  <div className="flex flex-col items-center justify-center gap-1">
                    {isUploading ? (
                      <Loader2 className="h-5 w-5 text-slate-400 animate-spin" />
                    ) : (
                      <Upload className="h-5 w-5 text-slate-400" />
                    )}
                    <p className="text-xs font-medium text-slate-700">
                      {isUploading
                        ? "Uploading file..."
                        : "Click to attach receipt or drag file here"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      JPG, PNG, or PDF up to 5.0 MB
                    </p>
                  </div>
                </div>
              )}
              {uploadError && (
                <p className="text-xs text-red-600 mt-1.5">{uploadError}</p>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isCalculatingDistance}
              className="px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-xs font-medium text-white shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Submitting...
                </>
              ) : (
                "Submit Claim"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
