import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminShell } from '@/components/layout/admin-shell';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ADMIN_PROXY_BASE_URL } from '@/constants/api';
import { ROUTES } from '@/constants/routes';
import { AdminLocaleProvider } from '@/context/admin-locale-context';
import { authKeys } from '@/features/auth/query-keys';
import { LoginForm } from '@/features/auth/components/login-form';
import { apiClient, setUnauthorizedHandler } from '@/lib/api-client';
import { analyticsService } from '@/services/analytics.service';
import { authService } from '@/services/auth.service';
import { medicinesService } from '@/services/medicines.service';
import type { AdminUser } from '@/types/auth';

const mockRouterReplace = vi.fn();
const mockRouterPush = vi.fn();

const mockRouter = {
  replace: mockRouterReplace,
  push: mockRouterPush,
  prefetch: vi.fn(),
};

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/dashboard',
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const SAMPLE_ADMIN: AdminUser = {
  id: 'admin-1',
  name: 'Mohamed ibrahem',
  email: 'moboray96@gmail.com',
  isActive: true,
  lastLoginAt: '2026-12-31T04:00:00.000Z',
  createdAt: '2026-12-31T03:00:00.000Z',
  updatedAt: '2026-12-31T04:00:00.000Z',
};

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

describe('Admin Frontend Auth Flow — Same-Origin Proxy & Redirect Safety', () => {
  const originalAdapter = apiClient.defaults.adapter;

  beforeEach(() => {
    mockRouterReplace.mockReset();
    mockRouterPush.mockReset();
    setUnauthorizedHandler(null);
    window.localStorage.clear();
    window.sessionStorage.clear();

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    setUnauthorizedHandler(null);
  });

  it('routes all admin auth and protected API requests through same-origin /api with credentials and no token storage', async () => {
    expect(apiClient.defaults.baseURL).toBe(ADMIN_PROXY_BASE_URL);
    expect(apiClient.defaults.baseURL).toBe('/api');
    expect(apiClient.defaults.withCredentials).toBe(true);

    const capturedConfigs: InternalAxiosRequestConfig[] = [];
    apiClient.defaults.adapter = async (config) => {
      capturedConfigs.push(config);
      if (config.url === '/admin/auth/login') {
        return {
          data: { success: true, message: 'Login successful', data: { admin: SAMPLE_ADMIN } },
          status: 200,
          statusText: 'OK',
          headers: { 'content-type': 'application/json' },
          config,
        };
      }
      if (config.url === '/admin/auth/me') {
        return {
          data: { success: true, message: 'OK', data: { admin: SAMPLE_ADMIN } },
          status: 200,
          statusText: 'OK',
          headers: { 'content-type': 'application/json' },
          config,
        };
      }
      if (config.url === '/admin/medicines') {
        return {
          data: { success: true, message: 'OK', data: { count: 0, medicines: [] } },
          status: 200,
          statusText: 'OK',
          headers: { 'content-type': 'application/json' },
          config,
        };
      }
      if (config.url === '/admin/analytics') {
        return {
          data: {
            success: true,
            message: 'OK',
            data: {
              summary: { totalMedicines: 0, activeMedicines: 0, totalScans: 0 },
              scansPerMedicine: [],
              scansByLanguage: [],
              recentScans: [],
            },
          },
          status: 200,
          statusText: 'OK',
          headers: { 'content-type': 'application/json' },
          config,
        };
      }
      if (config.url === '/admin/auth/logout') {
        return {
          data: { success: true, message: 'Logout successful', data: {} },
          status: 200,
          statusText: 'OK',
          headers: { 'content-type': 'application/json' },
          config,
        };
      }
      throw new Error(`Unexpected request URL: ${config.url}`);
    };

    const loggedIn = await authService.login({
      email: 'moboray96@gmail.com',
      password: 'DemoPassword123!',
    });
    expect(loggedIn.email).toBe('moboray96@gmail.com');

    const me = await authService.getMe();
    expect(me.id).toBe('admin-1');

    await medicinesService.list();
    await analyticsService.getOverview();
    await authService.logout();

    expect(capturedConfigs).toHaveLength(5);
    for (const cfg of capturedConfigs) {
      expect(cfg.baseURL).toBe('/api');
      expect(cfg.url).toMatch(/^\/admin\//);
      expect(cfg.withCredentials).toBe(true);
      expect(String(cfg.baseURL)).not.toContain('onrender.com');
    }

    // Never stores JWT tokens in browser storage
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('logs in once without triggering unauthorizedHandler on invalid credentials or duplicate redirects', async () => {
    const unauthorizedSpy = vi.fn();
    setUnauthorizedHandler(unauthorizedSpy);

    let loginAttempt = 0;
    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/admin/auth/me') {
        throw Object.assign(new Error('Unauthorized'), {
          isAxiosError: true,
          config,
          response: { status: 401, data: { message: 'Authentication required' } },
        });
      }
      if (config.url === '/admin/auth/login') {
        loginAttempt += 1;
        if (loginAttempt === 1) {
          throw Object.assign(new Error('Invalid credentials'), {
            isAxiosError: true,
            config,
            response: { status: 401, data: { message: 'Invalid email or password' } },
          });
        }
        return {
          data: { success: true, message: 'Login successful', data: { admin: SAMPLE_ADMIN } },
          status: 200,
          statusText: 'OK',
          headers: { 'content-type': 'application/json' },
          config,
        };
      }
      throw new Error(`Unexpected call: ${config.url}`);
    };

    const queryClient = createTestQueryClient();
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <AdminLocaleProvider initialLocale="en">
          <LoginForm />
        </AdminLocaleProvider>
      </QueryClientProvider>
    );

    const emailInput = container.querySelector('input[name="email"]') as HTMLInputElement;
    const passwordInput = container.querySelector(
      'input[name="password"]'
    ) as HTMLInputElement;
    const submitButton = screen.getByRole('button', { name: /sign in/i });
    expect(emailInput).toBeTruthy();
    expect(passwordInput).toBeTruthy();

    // Wait for initial unauthenticated /me check to settle
    await waitFor(() => {
      expect(unauthorizedSpy).toHaveBeenCalledTimes(1);
    });
    unauthorizedSpy.mockClear();

    // 1. Invalid password -> shows error alert, does NOT fire unauthorizedHandler
    fireEvent.change(emailInput, { target: { value: 'moboray96@gmail.com' } });
    fireEvent.change(passwordInput, { target: { value: 'WrongPass1!' } });
    fireEvent.click(submitButton);

    await screen.findByRole('alert');
    expect(unauthorizedSpy).not.toHaveBeenCalled();
    expect(mockRouterReplace).not.toHaveBeenCalled();

    // 2. Valid login -> navigates to /dashboard exactly once
    fireEvent.change(passwordInput, { target: { value: 'ValidPass123!' } });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockRouterReplace).toHaveBeenCalledTimes(1);
    });
    expect(mockRouterReplace).toHaveBeenCalledWith(ROUTES.DASHBOARD);
  });

  it('persists authenticated session in AdminShell and redirects once without loops when session expires', async () => {
    let authenticated = true;

    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/admin/auth/me') {
        if (!authenticated) {
          throw Object.assign(new Error('Unauthorized'), {
            isAxiosError: true,
            config,
            response: { status: 401, data: { message: 'Authentication required' } },
          });
        }
        return {
          data: { success: true, message: 'OK', data: { admin: SAMPLE_ADMIN } },
          status: 200,
          statusText: 'OK',
          headers: { 'content-type': 'application/json' },
          config,
        };
      }
      if (config.url === '/admin/medicines') {
        throw Object.assign(new Error('Unauthorized'), {
          isAxiosError: true,
          config,
          response: { status: 401, data: { message: 'Session expired' } },
        });
      }
      if (config.url === '/admin/analytics') {
        throw Object.assign(new Error('Unauthorized'), {
          isAxiosError: true,
          config,
          response: { status: 401, data: { message: 'Session expired' } },
        });
      }
      throw new Error(`Unexpected call: ${config.url}`);
    };

    const queryClient = createTestQueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AdminLocaleProvider initialLocale="en">
            <AdminShell>
              <div>Protected Admin Workspace</div>
            </AdminShell>
          </AdminLocaleProvider>
        </TooltipProvider>
      </QueryClientProvider>
    );

    // Session persists on reload via /api/admin/auth/me
    expect(await screen.findByText('Protected Admin Workspace')).toBeInTheDocument();
    expect(mockRouterReplace).not.toHaveBeenCalled();

    // Concurrent 401 failures from protected endpoints only redirect to /login ONCE
    authenticated = false;
    await Promise.allSettled([medicinesService.list(), analyticsService.getOverview()]);

    await waitFor(() => {
      expect(mockRouterReplace).toHaveBeenCalledTimes(1);
    });
    expect(mockRouterReplace).toHaveBeenCalledWith(ROUTES.LOGIN);
  });

  it('logs out through same-origin proxy, clears query cache, and redirects to /login without loops', async () => {
    let logoutCalled = false;

    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/admin/auth/me') {
        if (logoutCalled) {
          throw Object.assign(new Error('Unauthorized'), {
            isAxiosError: true,
            config,
            response: { status: 401, data: { message: 'Authentication required' } },
          });
        }
        return {
          data: { success: true, message: 'OK', data: { admin: SAMPLE_ADMIN } },
          status: 200,
          statusText: 'OK',
          headers: { 'content-type': 'application/json' },
          config,
        };
      }
      if (config.url === '/admin/auth/logout') {
        logoutCalled = true;
        return {
          data: { success: true, message: 'Logout successful', data: {} },
          status: 200,
          statusText: 'OK',
          headers: { 'content-type': 'application/json' },
          config,
        };
      }
      throw new Error(`Unexpected call: ${config.url}`);
    };

    const queryClient = createTestQueryClient();
    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AdminLocaleProvider initialLocale="en">
            <AdminShell>
              <div>Authenticated Content</div>
            </AdminShell>
          </AdminLocaleProvider>
        </TooltipProvider>
      </QueryClientProvider>
    );

    expect(await screen.findByText('Authenticated Content')).toBeInTheDocument();

    const signOutButtons = screen.getAllByRole('button', { name: /sign out/i });
    fireEvent.click(signOutButtons[0]!);

    await waitFor(() => {
      expect(logoutCalled).toBe(true);
      expect(mockRouterReplace).toHaveBeenCalledWith(ROUTES.LOGIN);
    });
    expect(queryClient.getQueryData(authKeys.me())).toBeUndefined();

    // Unmount AdminShell and mount LoginForm to verify zero post-logout redirect loop
    unmount();
    mockRouterReplace.mockClear();

    render(
      <QueryClientProvider client={queryClient}>
        <AdminLocaleProvider initialLocale="en">
          <LoginForm />
        </AdminLocaleProvider>
      </QueryClientProvider>
    );

    expect(await screen.findByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });
});
