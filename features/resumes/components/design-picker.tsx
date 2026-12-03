"use client"

import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"

import { DESIGN_IDS, SIZE_IDS, type DesignId, type SizeId } from "../lib/snapshot"
import { DESIGNS, SIZES } from "../template/designs"

/** Design and text size for a resume or letter PDF, above its preview. */
export function DesignPicker({
  id,
  design,
  size,
  onChange,
}: {
  id: string
  design: DesignId
  size: SizeId
  onChange: (next: { design: DesignId; size: SizeId }) => void
}) {
  return (
    <div className="mb-3 grid grid-cols-2 gap-3">
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${id}-design`}>Design</Label>
        <NativeSelect
          id={`${id}-design`}
          value={design}
          aria-describedby={`${id}-design-hint`}
          onChange={(e) => onChange({ design: e.target.value as DesignId, size })}
        >
          {DESIGN_IDS.map((d) => (
            <option key={d} value={d}>
              {DESIGNS[d].label}
            </option>
          ))}
        </NativeSelect>
        <p id={`${id}-design-hint`} className="text-xs font-semibold text-pow-muted">
          {DESIGNS[design].description}. All designs read cleanly in applicant tracking systems.
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${id}-size`}>Text size</Label>
        <NativeSelect id={`${id}-size`} value={size} onChange={(e) => onChange({ design, size: e.target.value as SizeId })}>
          {SIZE_IDS.map((s) => (
            <option key={s} value={s}>
              {SIZES[s].label}
            </option>
          ))}
        </NativeSelect>
      </div>
    </div>
  )
}
