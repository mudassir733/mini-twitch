"use client";

import * as RadixSelect from "@radix-ui/react-select";
import * as React from "react";

export type SelectOption = { value: string; label: string };

type Props = {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  ariaLabel: string;
  className?: string;
};

/** Thin Radix Select wrapper so the player file stays about HLS, not about markup. */
export function Select({
  value,
  onValueChange,
  options,
  ariaLabel,
  className,
}: Props) {
  return (
    <RadixSelect.Root value={value} onValueChange={onValueChange}>
      <RadixSelect.Trigger
        aria-label={ariaLabel}
        className={`inline-flex items-center justify-between gap-2 rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 outline-none hover:border-neutral-500 focus-visible:ring-2 focus-visible:ring-violet-500 data-[placeholder]:text-neutral-400 ${className ?? ""}`}
      >
        <RadixSelect.Value />
        <RadixSelect.Icon className="text-neutral-400">▾</RadixSelect.Icon>
      </RadixSelect.Trigger>

      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={6}
          className="z-50 overflow-hidden rounded-md border border-neutral-700 bg-neutral-900 shadow-xl"
        >
          <RadixSelect.Viewport className="p-1">
            {options.map((o) => (
              <RadixSelect.Item
                key={o.value}
                value={o.value}
                className="relative flex cursor-pointer select-none items-center rounded px-6 py-1.5 text-sm text-neutral-200 outline-none data-[highlighted]:bg-violet-600 data-[highlighted]:text-white"
              >
                <RadixSelect.ItemIndicator className="absolute left-1.5">
                  ✓
                </RadixSelect.ItemIndicator>
                <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
