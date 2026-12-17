"use client";

import React, { useEffect, useMemo } from "react";
import {
  X,
  ExternalLink,
  Download,
  FileText,
  Image as ImageIcon,
} from "lucide-react";
import { Attachment } from "@/lib/types";

interface EvidencePreviewModalProps {
  attachment: Attachment | null;
  onClose: () => void;
}

export function EvidencePreviewModal({
  attachment,
  onClose,
}: EvidencePreviewModalProps) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    if (attachment) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.body.style.overflow = "auto";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [attachment, onClose]);

  const previewUrl = useMemo(() => {
    if (!attachment) return "";
    const url = attachment.fileUrl;
    if (!url.startsWith("data:")) return url;

    try {
      const [header, base64Data] = url.split(",");
      const mimeMatch = header.match(/data:([^;]+)/);
      const mime = mimeMatch ? mimeMatch[1] : attachment.fileType || "application/octet-stream";
      const binary = atob(base64Data || "");
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return URL.createObjectURL(new Blob([bytes], { type: mime }));
    } catch {
      return url;
    }
  }, [attachment]);

  useEffect(() => {
    return () => {
      if (previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (!attachment) return null;

  const isPdf =
    attachment.fileType === "application/pdf" ||
    attachment.fileName.toLowerCase().endsWith(".pdf") ||
    attachment.fileUrl.toLowerCase().endsWith(".pdf");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-white border border-slate-200 rounded-lg shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5 truncate mr-4">
            <div className="p-1.5 rounded bg-slate-100 text-slate-600">
              {isPdf ? (
                <FileText className="h-4 w-4" />
              ) : (
                <ImageIcon className="h-4 w-4" />
              )}
            </div>
            <div className="truncate">
              <h3 className="text-sm font-semibold text-slate-900 truncate">
                {attachment.fileName}
              </h3>
              <p className="text-xs text-slate-500">
                {isPdf ? "PDF Document" : "Image"} &bull;{" "}
                {Math.round(attachment.fileSize / 1024)} KB
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors"
              title="Open in new tab"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
            <a
              href={previewUrl}
              download={attachment.fileName}
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors"
              title="Download file"
            >
              <Download className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Content Viewer */}
        <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-100 min-h-[460px]">
          {isPdf ? (
            <div className="w-full h-[68vh] rounded border border-slate-200 bg-white overflow-hidden flex flex-col">
              <object
                data={`${previewUrl}#view=FitH`}
                type="application/pdf"
                className="w-full h-full flex-1"
                aria-label={attachment.fileName}
              >
                <iframe
                  src={`${previewUrl}#view=FitH`}
                  title={attachment.fileName}
                  className="w-full h-full border-0"
                >
                  <div className="flex flex-col items-center justify-center h-full p-8 text-center text-slate-600">
                    <FileText className="h-10 w-10 text-slate-400 mb-2" />
                    <p className="text-sm font-medium text-slate-800">
                      Inline PDF preview is not available in this browser
                    </p>
                    <a
                      href={previewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 px-3.5 py-2 bg-blue-600 text-white font-medium rounded-md text-xs hover:bg-blue-700"
                    >
                      Open PDF in New Tab
                    </a>
                  </div>
                </iframe>
              </object>
            </div>
          ) : (
            <div className="relative max-h-[68vh] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt={attachment.fileName}
                className="max-h-[68vh] max-w-full object-contain rounded border border-slate-200 bg-white shadow-sm"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span>Supporting Receipt Attachment</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
