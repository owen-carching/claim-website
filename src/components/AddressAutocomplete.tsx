"use client";

import React, { useState, useEffect, useRef } from "react";
import { MapPin, Loader2, X } from "lucide-react";
import { GeocodeResult } from "@/lib/types";

interface AddressAutocompleteProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string, selectedLocation?: GeocodeResult | null) => void;
  required?: boolean;
}

export function AddressAutocomplete({
  id,
  label,
  placeholder,
  value,
  onChange,
  required = false,
}: AddressAutocompleteProps) {
  const [query, setQuery] = useState(value);
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setQuery(val);
    onChange(val, null);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (!val || val.trim().length < 2) {
      setResults([]);
      setIsLoading(false);
      setIsOpen(false);
      return;
    }

    setIsLoading(true);
    setIsOpen(true);

    debounceTimerRef.current = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/geocode?q=${encodeURIComponent(val.trim())}`
        );
        if (response.ok) {
          const data: GeocodeResult[] = await response.json();
          setResults(data);
          setSelectedIndex(-1);
        } else {
          setResults([]);
        }
      } catch (err) {
        console.error("Autocomplete fetch error:", err);
        setResults([]);
      } finally {
        setIsLoading(false);
      }
    }, 400);
  };

  const handleSelect = (item: GeocodeResult) => {
    const cleanAddress = formatDisplayName(item.display_name);
    setQuery(cleanAddress);
    setIsOpen(false);
    setResults([]);
    onChange(cleanAddress, item);
  };

  const handleClear = () => {
    setQuery("");
    setResults([]);
    setIsOpen(false);
    onChange("", null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || results.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < results.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : results.length - 1));
    } else if (e.key === "Enter" && selectedIndex >= 0) {
      e.preventDefault();
      handleSelect(results[selectedIndex]);
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  const formatDisplayName = (fullName: string) => {
    const parts = fullName.split(",").map((s) => s.trim());
    return parts.slice(0, 4).join(", ");
  };

  return (
    <div className="relative w-full" ref={containerRef}>
      <label
        htmlFor={id}
        className="block text-xs font-medium text-slate-700 mb-1"
      >
        {label} {required && <span className="text-red-600">*</span>}
      </label>

      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <MapPin className="h-3.5 w-3.5 text-slate-400" />
        </div>

        <input
          id={id}
          type="text"
          value={query}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (results.length > 0) setIsOpen(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full pl-8 pr-8 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
        />

        <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center">
          {isLoading ? (
            <Loader2 className="h-3.5 w-3.5 text-slate-400 animate-spin" />
          ) : query ? (
            <button
              type="button"
              onClick={handleClear}
              className="p-0.5 text-slate-400 hover:text-slate-600 transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {isOpen && (
        <div
          data-testid={`${id}-dropdown`}
          className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-md shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100"
        >
          {isLoading && results.length === 0 ? (
            <div className="p-3 text-xs text-slate-500 flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
              Searching locations...
            </div>
          ) : results.length > 0 ? (
            results.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const formattedName = formatDisplayName(item.display_name);

              return (
                <button
                  key={`${item.place_id}-${idx}`}
                  type="button"
                  data-testid={`${id}-option`}
                  data-index={idx}
                  onClick={() => handleSelect(item)}
                  className={`w-full text-left px-3 py-2 text-xs transition-colors ${
                    isSelected
                      ? "bg-blue-50 text-blue-900"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <p className="font-medium text-slate-900 truncate">
                    {formattedName}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {item.display_name}
                  </p>
                </button>
              );
            })
          ) : query.length >= 2 && !isLoading ? (
            <div className="p-3 text-xs text-slate-500">
              No matching locations found for &quot;{query}&quot;
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
