"use client";

import { useId, useState } from "react";
import { COUNTRIES, joinPhone, splitPhone } from "@/shared/countries";

const CONTROL_CLASSES =
  "border border-ink/20 rounded-sm py-3 text-sm bg-white focus:outline-none focus:border-brand-teal focus:ring-1 focus:ring-brand-teal transition-colors";

type PhoneFieldProps = {
  label: string;
  value: string;
  onChange: (phone: string) => void;
  onBlur?: () => void;
  error?: string;
  name?: string;
};

// A country dial code and the number, kept together as one value such as
// "+91 98765 43210".
export function PhoneField({ label, value, onChange, onBlur, error, name }: PhoneFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const [initial] = useState(() => splitPhone(value));
  const [country, setCountry] = useState(initial.country);
  const [number, setNumber] = useState(initial.number);

  const update = (nextCountry: string, nextNumber: string) => {
    setCountry(nextCountry);
    setNumber(nextNumber);
    onChange(joinPhone(nextCountry, nextNumber));
  };

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink mb-1.5">
        {label}
      </label>
      <div className="flex gap-2">
        <select
          aria-label="Country code"
          value={country}
          onChange={(event) => update(event.target.value, number)}
          onBlur={onBlur}
          className={`${CONTROL_CLASSES} w-32 shrink-0 px-2`}
        >
          {COUNTRIES.map((option) => (
            <option key={option.code} value={option.code}>
              {option.dial} {option.name}
            </option>
          ))}
        </select>
        <input
          id={id}
          name={name}
          type="tel"
          autoComplete="tel-national"
          inputMode="tel"
          placeholder="98765 43210"
          value={number}
          onChange={(event) => update(country, event.target.value)}
          onBlur={onBlur}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`${CONTROL_CLASSES} w-full min-w-0 px-4`}
        />
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
