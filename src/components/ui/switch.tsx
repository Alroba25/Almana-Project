'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

interface SwitchProps
  extends Omit<React.ComponentProps<'button'>, 'onChange' | 'type'> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

function Switch({
  checked,
  onCheckedChange,
  disabled,
  className,
  ...props
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-state={checked ? 'checked' : 'unchecked'}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 shadow-2xs transition-colors outline-none',
        'focus-visible:ring-ring/40 focus-visible:ring-[3px]',
        'disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-brand-teal-strong' : 'bg-input',
        className
      )}
      {...props}
    >
      <span
        data-state={checked ? 'checked' : 'unchecked'}
        className={cn(
          'pointer-events-none block size-5 rounded-full bg-white shadow-xs transition-transform',
          checked ? 'ltr:translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
        )}
      />
    </button>
  );
}

export { Switch };
