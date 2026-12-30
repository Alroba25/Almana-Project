'use client';

import { useTheme } from 'next-themes';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

function Toaster({ position = 'bottom-right', ...props }: ToasterProps) {
  const { theme = 'light' } = useTheme();
  const resolvedTheme: ToasterProps['theme'] =
    theme === 'dark' || theme === 'light' || theme === 'system' ? theme : 'light';

  return (
    <Sonner
      theme={resolvedTheme}
      position={position}
      closeButton
      richColors
      expand={false}
      visibleToasts={4}
      gap={10}
      offset={{ bottom: 20, right: 20 }}
      mobileOffset={{ bottom: 16, right: 16, left: 16 }}
      className="toaster group"
      toastOptions={{
        duration: 4200,
        classNames: {
          toast:
            'group toast rounded-xl border border-border bg-card text-card-foreground shadow-[var(--shadow-clinical-lg)] font-sans text-sm',
          title: 'font-medium text-foreground leading-snug',
          description: 'text-xs text-muted-foreground leading-relaxed',
          actionButton:
            'bg-primary text-primary-foreground rounded-md text-xs font-medium',
          cancelButton:
            'bg-muted text-muted-foreground rounded-md text-xs font-medium',
          closeButton:
            'border-border bg-card text-muted-foreground hover:text-foreground',
          success:
            'border-emerald-200 bg-card text-foreground dark:border-emerald-500/30',
          error:
            'border-destructive/30 bg-card text-foreground dark:border-destructive/40',
          warning:
            'border-amber-200 bg-card text-foreground dark:border-amber-500/30',
          loading: 'border-border bg-card text-foreground',
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
