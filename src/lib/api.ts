import type {
  ActivityLogItem,
  AdminCustomerListItem,
  AdminStats,
  AdminUser,
  CustomerProfile,
} from '../types';

async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    body?: Record<string, unknown>;
    token?: string | null;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const response = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export const api = {
  // Customer Auth & Self-Service
  registerCustomer(fullName: string, mobileNumber: string) {
    return apiRequest<{ token: string; profile: CustomerProfile }>('/api/customer/register', {
      method: 'POST',
      body: { fullName, mobileNumber },
    });
  },

  requestCustomerOtp(mobileNumber: string) {
    return apiRequest<{
      sent: boolean;
      expiresInSeconds: number;
      customerFirstName: string;
      previewOtp: string;
    }>('/api/customer/request-otp', {
      method: 'POST',
      body: { mobileNumber },
    });
  },

  verifyCustomerOtp(mobileNumber: string, otp: string) {
    return apiRequest<{ token: string; profile: CustomerProfile }>('/api/customer/verify-otp', {
      method: 'POST',
      body: { mobileNumber, otp },
    });
  },

  getCustomerProfile(token: string) {
    return apiRequest<{ profile: CustomerProfile }>('/api/customer/me', { token });
  },

  createCustomerStreamTicket(token: string) {
    return apiRequest<{ ticket: string }>('/api/customer/stream-ticket', {
      method: 'POST',
      token,
    });
  },

  // Admin Gate & Auth
  verifyAdminGatePin(pin: string) {
    return apiRequest<{ verified: boolean; gateToken: string; needsBootstrap: boolean }>(
      '/api/admin/verify-gate-pin',
      {
        method: 'POST',
        body: { pin },
      }
    );
  },

  bootstrapAdmin(gateToken: string, fullName: string, email: string, password: string) {
    return apiRequest<{ token: string; admin: AdminUser }>('/api/admin/bootstrap', {
      method: 'POST',
      token: gateToken,
      body: { fullName, email, password },
    });
  },

  loginAdmin(gateToken: string, email: string, password: string) {
    return apiRequest<{ token: string; admin: AdminUser }>('/api/admin/login', {
      method: 'POST',
      token: gateToken,
      body: { email, password },
    });
  },

  // Protected Admin Operations
  getAdminStats(adminToken: string) {
    return apiRequest<{ stats: AdminStats }>('/api/admin/stats', { token: adminToken });
  },

  getAdminCustomers(adminToken: string, query: string) {
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    return apiRequest<{ customers: AdminCustomerListItem[] }>(`/api/admin/customers${qs}`, {
      token: adminToken,
    });
  },

  getAdminCustomerDetail(adminToken: string, customerId: string) {
    return apiRequest<{ profile: CustomerProfile }>(
      `/api/admin/customers/${encodeURIComponent(customerId)}`,
      { token: adminToken }
    );
  },

  addStamp(adminToken: string, customerId: string, pin: string, note: string) {
    return apiRequest<{
      success: boolean;
      completed: boolean;
      stampCount: number;
      stampLimit: number;
      profile: CustomerProfile;
    }>(`/api/admin/customers/${encodeURIComponent(customerId)}/stamps`, {
      method: 'POST',
      token: adminToken,
      body: { pin, note },
    });
  },

  increaseStampLimit(adminToken: string, customerId: string, pin: string, newLimit: number) {
    return apiRequest<{ success: boolean; newLimit: number; profile: CustomerProfile }>(
      `/api/admin/customers/${encodeURIComponent(customerId)}/increase-limit`,
      {
        method: 'POST',
        token: adminToken,
        body: { pin, newLimit },
      }
    );
  },

  clearStamps(adminToken: string, customerId: string, pin: string, reason: string) {
    return apiRequest<{ success: boolean; profile: CustomerProfile }>(
      `/api/admin/customers/${encodeURIComponent(customerId)}/clear-stamps`,
      {
        method: 'POST',
        token: adminToken,
        body: { pin, reason },
      }
    );
  },

  startNextCycle(adminToken: string, customerId: string, pin: string) {
    return apiRequest<{ success: boolean; profile: CustomerProfile }>(
      `/api/admin/customers/${encodeURIComponent(customerId)}/start-next-cycle`,
      {
        method: 'POST',
        token: adminToken,
        body: { pin },
      }
    );
  },

  redeemReward(adminToken: string, rewardId: string, pin: string) {
    return apiRequest<{ success: boolean; profile: CustomerProfile }>(
      `/api/admin/rewards/${encodeURIComponent(rewardId)}/redeem`,
      {
        method: 'POST',
        token: adminToken,
        body: { pin },
      }
    );
  },

  getActivityLogs(adminToken: string) {
    return apiRequest<{ logs: ActivityLogItem[] }>('/api/admin/activity-logs', {
      token: adminToken,
    });
  },
};

export function formatDateTime(sqliteDate: string | null | undefined): string {
  if (!sqliteDate) return '—';
  // SQLite datetime('now') produces 'YYYY-MM-DD HH:MM:SS' in UTC
  const iso = sqliteDate.includes('T') ? sqliteDate : `${sqliteDate.replace(' ', 'T')}Z`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return sqliteDate;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

export function formatShortDate(sqliteDate: string | null | undefined): string {
  if (!sqliteDate) return '—';
  const iso = sqliteDate.includes('T') ? sqliteDate : `${sqliteDate.replace(' ', 'T')}Z`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return sqliteDate;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(parsed);
}
