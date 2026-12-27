'use client';

import { useMemo, useState } from 'react';
import { Input, Select } from '../ui/Input';
import {
  TAX_PERIOD_PRESETS,
  type TaxPeriodPreset,
  taxPeriodForPreset,
  formatTaxPeriodLabel,
  countMonthsInPeriod,
} from '@/lib/financial-year';

const MONTHS = [
  { value: '1', label: 'January' }, { value: '2', label: 'February' },
  { value: '3', label: 'March' }, { value: '4', label: 'April' },
  { value: '5', label: 'May' }, { value: '6', label: 'June' },
  { value: '7', label: 'July' }, { value: '8', label: 'August' },
  { value: '9', label: 'September' }, { value: '10', label: 'October' },
  { value: '11', label: 'November' }, { value: '12', label: 'December' },
];

export type TaxPeriodValue = {
  fromMonth: number;
  fromYear: number;
  toMonth: number;
  toYear: number;
};

type Props = {
  financialYear: string;
  value: TaxPeriodValue;
  onChange: (next: TaxPeriodValue) => void;
  compact?: boolean;
};

export function taxPeriodSummary(value: TaxPeriodValue) {
  const label = formatTaxPeriodLabel(value.fromMonth, value.fromYear, value.toMonth, value.toYear);
  const count = countMonthsInPeriod(value.fromMonth, value.fromYear, value.toMonth, value.toYear);
  return { label, count };
}

export default function TaxPeriodSelector({ financialYear, value, onChange, compact }: Props) {
  const [activePreset, setActivePreset] = useState<TaxPeriodPreset | 'CUSTOM'>('JUL_MAR');

  const summary = useMemo(() => taxPeriodSummary(value), [value]);

  const applyPreset = (preset: TaxPeriodPreset) => {
    const period = taxPeriodForPreset(financialYear, preset);
    if (!period) return;
    setActivePreset(preset);
    onChange({
      fromMonth: period.from.month,
      fromYear: period.from.year,
      toMonth: period.to.month,
      toYear: period.to.year,
    });
  };

  const patch = (patchValue: Partial<TaxPeriodValue>) => {
    setActivePreset('CUSTOM');
    onChange({ ...value, ...patchValue });
  };

  return (
    <div className="space-y-3">
      <div>
        <p className="text-xs font-medium text-slate-700 mb-2">Quick period (Pakistan FY)</p>
        <div className="flex flex-wrap gap-2">
          {TAX_PERIOD_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              title={taxPeriodForPreset(financialYear, p.id)?.label}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                activePreset === p.id
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50'
              }`}
            >
              {p.label}
              <span className={`ml-1 font-normal ${activePreset === p.id ? 'text-emerald-100' : 'text-slate-400'}`}>
                ({p.hint})
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className={`flex flex-wrap items-end gap-4 ${compact ? '' : ''}`}>
        <Select
          label="From month"
          value={value.fromMonth.toString()}
          onChange={(e) => patch({ fromMonth: parseInt(e.target.value) })}
          options={MONTHS}
          className="w-36"
        />
        <Input
          label="From year"
          type="number"
          value={value.fromYear}
          onChange={(e) => patch({ fromYear: parseInt(e.target.value) })}
          className="w-28"
        />
        <Select
          label="To month"
          value={value.toMonth.toString()}
          onChange={(e) => patch({ toMonth: parseInt(e.target.value) })}
          options={MONTHS}
          className="w-36"
        />
        <Input
          label="To year"
          type="number"
          value={value.toYear}
          onChange={(e) => patch({ toYear: parseInt(e.target.value) })}
          className="w-28"
        />
      </div>

      <div className="rounded-lg border border-teal-200 bg-teal-50/60 px-3 py-2">
        <p className="text-xs text-teal-900">
          <span className="font-semibold">Selected period:</span> {summary.label}{' '}
          <span className="text-teal-700">({summary.count} month{summary.count !== 1 ? 's' : ''})</span>
          {' · '}
          Generate, release, and download use this range only.
        </p>
      </div>
    </div>
  );
}

/** Reset period when financial year changes (call from parent useEffect). */
export function defaultTaxPeriodForYear(fy: string): TaxPeriodValue | null {
  const def = taxPeriodForPreset(fy, 'JUL_MAR');
  if (!def) return null;
  return {
    fromMonth: def.from.month,
    fromYear: def.from.year,
    toMonth: def.to.month,
    toYear: def.to.year,
  };
}
