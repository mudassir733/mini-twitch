"use client";

import * as Tooltip from "@radix-ui/react-tooltip";

type Props = { label: string; value: string; hint: string };

/** One metric tile. The Radix tooltip carries the "why does this number matter" note. */
export function Stat({ label, value, hint }: Props) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <div className="cursor-help rounded-lg border border-neutral-800 bg-neutral-900/60 px-3 py-2">
          <div className="text-[11px] uppercase tracking-wide text-neutral-500">
            {label}
          </div>
          <div className="font-mono text-sm text-neutral-100">{value}</div>
        </div>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          className="z-50 max-w-xs rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-xs leading-relaxed text-neutral-200 shadow-xl"
        >
          {hint}
          <Tooltip.Arrow className="fill-neutral-800" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
