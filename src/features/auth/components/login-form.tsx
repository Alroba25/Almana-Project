'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { ROUTES } from '@/constants/routes';
import { useAdminLocale } from '@/context/admin-locale-context';
import { getUserFriendlyErrorMessage } from '@/lib/api-error';
import type { LoginFormValues } from '@/schemas/auth';
import { useAdminSession, useLoginMutation } from '../hooks/use-admin-auth';

export function LoginForm() {
  const router = useRouter();
  const { t } = useAdminLocale();
  const [showPassword, setShowPassword] = useState(false);

  const sessionQuery = useAdminSession();
  const loginMutation = useLoginMutation();

  useEffect(() => {
    if (sessionQuery.data && !loginMutation.isPending && !loginMutation.isSuccess) {
      router.replace(ROUTES.DASHBOARD);
    }
  }, [sessionQuery.data, loginMutation.isPending, loginMutation.isSuccess, router]);

  const localizedLoginSchema = useMemo(
    () =>
      z.object({
        email: z
          .string()
          .trim()
          .min(1, t.auth.emailRequired)
          .pipe(z.email(t.auth.emailInvalid)),
        password: z.string().min(1, t.auth.passwordRequired),
      }),
    [t.auth.emailInvalid, t.auth.emailRequired, t.auth.passwordRequired]
  );

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(localizedLoginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = (values: LoginFormValues) => {
    loginMutation.mutate({
      email: values.email.trim().toLowerCase(),
      password: values.password,
    });
  };

  const errorMessage = loginMutation.isError
    ? getUserFriendlyErrorMessage(loginMutation.error, t.auth.invalidCredentials)
    : null;

  return (
    <Card className="overflow-hidden border-border border-t-2 border-t-brand-turquoise/80 py-0 shadow-[var(--shadow-clinical-lg)]">
      <CardContent className="p-6 sm:p-8">
        <div className="mb-6">
          <Badge variant="teal" className="mb-3">
            {t.auth.badge}
          </Badge>
          <h2 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-foreground">
            {t.auth.title}
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {t.auth.subtitle}
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-lg border border-destructive/25 bg-destructive/5 px-3.5 py-3 text-xs leading-relaxed text-foreground"
          >
            <AlertCircle
              className="mt-0.5 size-4 shrink-0 text-destructive"
              aria-hidden="true"
            />
            <p>{errorMessage}</p>
          </div>
        )}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.auth.emailLabel}</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        dir="ltr"
                        type="email"
                        autoComplete="email"
                        placeholder={t.auth.emailPlaceholder}
                        className="ltr:pl-10 ltr:pr-3 rtl:pl-3 rtl:pr-10 rtl:text-left"
                        disabled={loginMutation.isPending}
                        {...field}
                        onChange={(event) => {
                          field.onChange(event);
                          if (loginMutation.isError) loginMutation.reset();
                        }}
                      />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.auth.passwordLabel}</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder={t.auth.passwordPlaceholder}
                        className="ps-10 pe-10"
                        disabled={loginMutation.isPending}
                        {...field}
                        onChange={(event) => {
                          field.onChange(event);
                          if (loginMutation.isError) loginMutation.reset();
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? t.auth.hidePassword : t.auth.showPassword
                        }
                        className="absolute top-1/2 end-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        {showPassword ? (
                          <EyeOff className="size-4" aria-hidden="true" />
                        ) : (
                          <Eye className="size-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button
              type="submit"
              size="lg"
              disabled={loginMutation.isPending}
              className="mt-2 w-full"
            >
              {loginMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  <span>{t.auth.submittingButton}</span>
                </>
              ) : (
                <span>{t.auth.submitButton}</span>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
