import React from 'react';
import type { FontCategory, FontOption } from '../constants/fonts';

const CATEGORY_LABELS: Record<FontCategory, string> = {
  'sans-serif': 'Sans-Serif',
  serif: 'Serif',
  monospace: 'Monospace',
};

interface FontSelectProps {
  label: string;
  prefix?: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly FontOption[];
  groupByCategory?: boolean;
  className?: string;
}

export const FontSelect: React.FC<FontSelectProps> = ({
  label,
  prefix,
  value,
  onChange,
  options,
  groupByCategory = false,
  className = '',
}) => {
  const formatLabel = (optionLabel: string) =>
    prefix ? `${prefix}: ${optionLabel}` : optionLabel;

  const renderOptions = () => {
    if (!groupByCategory) {
      return options.map((option) => (
        <option
          key={option.id}
          value={option.value}
          style={{ fontFamily: option.value }}
        >
          {formatLabel(option.label)}
        </option>
      ));
    }

    const categories = Array.from(new Set(options.map((option) => option.category)));
    return categories.map((category) => (
      <optgroup key={category} label={CATEGORY_LABELS[category]}>
        {options
          .filter((option) => option.category === category)
          .map((option) => (
            <option
              key={option.id}
              value={option.value}
              style={{ fontFamily: option.value }}
            >
              {formatLabel(option.label)}
            </option>
          ))}
      </optgroup>
    ));
  };

  return (
    <select
      title={label}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`p-2 border border-gray-300 dark:border-gray-600 rounded text-xs bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 ${className}`}
    >
      {renderOptions()}
    </select>
  );
};
