import type {
  ActivityLogDTO,
  AnalyticsOverview,
  ApiError,
  ApiSuccess,
  AuthResponse,
  CurrencyCode,
  DashboardSummary,
  ExpenseCategory,
  ExpenseCommentDTO,
  ExpenseDTO,
  ExpenseSplitInput,
  FriendBalanceDTO,
  GroupDetail,
  GroupSummary,
  HealthStatus,
  NotificationDTO,
  PublicAppConfig,
  PublicGroupStatement,
  RecurringFrequency,
  RecurringRuleDTO,
  SettlementDTO,
  SplitType,
  UserSummary,
} from '@spliteasy/shared';
import axios, { AxiosError } from 'axios';

const TOKEN_STORAGE_KEY = 'spliteasy_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors in restricted contexts
  }
}

const baseURL = import.meta.env.VITE_API_URL?.trim() || '';

export const apiClient = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 12000,
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function extractErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof AxiosError) {
    const data = error.response?.data as ApiError | undefined;
    if (data?.error?.message) return data.error.message;
    if (error.message === 'Network Error') return 'Could not reach the API server.';
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

// Health & runtime config
export async function fetchHealth(): Promise<HealthStatus> {
  const { data } = await apiClient.get<ApiSuccess<HealthStatus>>('/api/health');
  return data.data;
}

export async function fetchAppConfig(): Promise<PublicAppConfig> {
  const { data } = await apiClient.get<ApiSuccess<PublicAppConfig>>('/api/config');
  return data.data;
}

// Auth
export async function registerUser(payload: {
  name: string;
  email: string;
  password: string;
  defaultCurrency?: CurrencyCode;
}): Promise<AuthResponse> {
  const { data } = await apiClient.post<ApiSuccess<AuthResponse>>('/api/auth/register', payload);
  return data.data;
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const { data } = await apiClient.post<ApiSuccess<AuthResponse>>('/api/auth/login', payload);
  return data.data;
}

export async function fetchMe(): Promise<UserSummary> {
  const { data } = await apiClient.get<ApiSuccess<UserSummary>>('/api/auth/me');
  return data.data;
}

export async function updateProfile(payload: {
  name?: string;
  defaultCurrency?: CurrencyCode;
  upiId?: string;
}): Promise<UserSummary> {
  const { data } = await apiClient.patch<ApiSuccess<UserSummary>>('/api/auth/me', payload);
  return data.data;
}

export async function changePassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  await apiClient.post('/api/auth/change-password', payload);
}

// Dashboard, Friends, Analytics, Activity, Notifications
export async function fetchDashboard(): Promise<DashboardSummary> {
  const { data } = await apiClient.get<ApiSuccess<DashboardSummary>>('/api/dashboard');
  return data.data;
}

export async function fetchFriends(): Promise<FriendBalanceDTO[]> {
  const { data } = await apiClient.get<ApiSuccess<FriendBalanceDTO[]>>('/api/friends');
  return data.data;
}

export async function fetchAnalytics(): Promise<AnalyticsOverview> {
  const { data } = await apiClient.get<ApiSuccess<AnalyticsOverview>>('/api/analytics');
  return data.data;
}

export async function fetchGlobalActivity(params?: {
  groupId?: string;
  action?: string;
}): Promise<ActivityLogDTO[]> {
  const { data } = await apiClient.get<ApiSuccess<ActivityLogDTO[]>>('/api/activity', { params });
  return data.data;
}

export async function fetchNotifications(): Promise<{
  items: NotificationDTO[];
  unreadCount: number;
}> {
  const { data } =
    await apiClient.get<ApiSuccess<{ items: NotificationDTO[]; unreadCount: number }>>(
      '/api/notifications',
    );
  return data.data;
}

export async function markNotificationRead(id: string): Promise<void> {
  await apiClient.patch(`/api/notifications/${id}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiClient.post('/api/notifications/read-all');
}

// Groups
export async function fetchGroups(includeArchived = false): Promise<GroupSummary[]> {
  const { data } = await apiClient.get<ApiSuccess<GroupSummary[]>>('/api/groups', {
    params: includeArchived ? { includeArchived: 'true' } : undefined,
  });
  return data.data;
}

export async function fetchGroupDetail(groupId: string): Promise<GroupDetail> {
  const { data } = await apiClient.get<ApiSuccess<GroupDetail>>(`/api/groups/${groupId}`);
  return data.data;
}

export async function createGroup(payload: {
  name: string;
  description?: string;
  currency?: CurrencyCode;
}): Promise<GroupDetail> {
  const { data } = await apiClient.post<ApiSuccess<GroupDetail>>('/api/groups', payload);
  return data.data;
}

export async function joinGroupByCode(inviteCode: string): Promise<GroupDetail> {
  const { data } = await apiClient.post<ApiSuccess<GroupDetail>>('/api/groups/join', {
    inviteCode,
  });
  return data.data;
}

export async function updateGroup(
  groupId: string,
  payload: {
    name?: string;
    description?: string;
    currency?: CurrencyCode;
    archived?: boolean;
    monthlyBudgetPaise?: number | null;
  },
): Promise<GroupDetail> {
  const { data } = await apiClient.patch<ApiSuccess<GroupDetail>>(
    `/api/groups/${groupId}`,
    payload,
  );
  return data.data;
}

export async function deleteGroup(groupId: string): Promise<void> {
  await apiClient.delete(`/api/groups/${groupId}`);
}

export async function addGroupMember(groupId: string, email: string): Promise<GroupDetail> {
  const { data } = await apiClient.post<ApiSuccess<GroupDetail>>(`/api/groups/${groupId}/members`, {
    email,
  });
  return data.data;
}

export async function removeGroupMember(groupId: string, userId: string): Promise<void> {
  await apiClient.delete(`/api/groups/${groupId}/members/${userId}`);
}

export async function regenerateInviteCode(groupId: string): Promise<GroupDetail> {
  const { data } = await apiClient.post<ApiSuccess<GroupDetail>>(
    `/api/groups/${groupId}/regenerate-invite`,
  );
  return data.data;
}

export async function updateGroupShare(
  groupId: string,
  payload: { enabled: boolean; regenerate?: boolean },
): Promise<GroupDetail> {
  const { data } = await apiClient.post<ApiSuccess<GroupDetail>>(
    `/api/groups/${groupId}/share`,
    payload,
  );
  return data.data;
}

export async function sendPaymentReminder(
  groupId: string,
  targetUserId: string,
  amountPaise: number,
): Promise<void> {
  await apiClient.post(`/api/groups/${groupId}/remind`, { targetUserId, amountPaise });
}

export async function fetchGroupActivity(groupId: string): Promise<ActivityLogDTO[]> {
  const { data } = await apiClient.get<ApiSuccess<ActivityLogDTO[]>>(
    `/api/groups/${groupId}/activity`,
  );
  return data.data;
}

export async function downloadGroupCsv(groupId: string, groupName: string): Promise<void> {
  const response = await apiClient.get<Blob>(`/api/groups/${groupId}/export.csv`, {
    responseType: 'blob',
  });
  const slug =
    groupName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'group';
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `spliteasy-${slug}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

// Expenses
export interface ExpenseInputPayload {
  description: string;
  category: ExpenseCategory;
  amountPaise: number;
  paidByUserId: string;
  splitType: SplitType;
  splits: ExpenseSplitInput[];
  incurredAt?: string;
  notes?: string;
}

export async function fetchGroupExpenses(
  groupId: string,
  params?: { category?: string; search?: string; onlyTrash?: boolean },
): Promise<ExpenseDTO[]> {
  const { data } = await apiClient.get<ApiSuccess<ExpenseDTO[]>>(
    `/api/groups/${groupId}/expenses`,
    {
      params: {
        ...params,
        ...(params?.onlyTrash ? { onlyTrash: 'true' } : {}),
      },
    },
  );
  return data.data;
}

export async function createExpense(
  groupId: string,
  payload: ExpenseInputPayload,
): Promise<ExpenseDTO> {
  const { data } = await apiClient.post<ApiSuccess<ExpenseDTO>>(
    `/api/groups/${groupId}/expenses`,
    payload,
  );
  return data.data;
}

export async function updateExpense(
  groupId: string,
  expenseId: string,
  payload: ExpenseInputPayload,
): Promise<ExpenseDTO> {
  const { data } = await apiClient.patch<ApiSuccess<ExpenseDTO>>(
    `/api/groups/${groupId}/expenses/${expenseId}`,
    payload,
  );
  return data.data;
}

export async function deleteExpense(
  groupId: string,
  expenseId: string,
  permanent = false,
): Promise<void> {
  await apiClient.delete(`/api/groups/${groupId}/expenses/${expenseId}`, {
    params: permanent ? { permanent: 'true' } : undefined,
  });
}

export async function restoreExpense(groupId: string, expenseId: string): Promise<ExpenseDTO> {
  const { data } = await apiClient.post<ApiSuccess<ExpenseDTO>>(
    `/api/groups/${groupId}/expenses/${expenseId}/restore`,
  );
  return data.data;
}

export async function fetchExpenseComments(
  groupId: string,
  expenseId: string,
): Promise<ExpenseCommentDTO[]> {
  const { data } = await apiClient.get<ApiSuccess<ExpenseCommentDTO[]>>(
    `/api/groups/${groupId}/expenses/${expenseId}/comments`,
  );
  return data.data;
}

export async function createExpenseComment(
  groupId: string,
  expenseId: string,
  body: string,
): Promise<ExpenseCommentDTO> {
  const { data } = await apiClient.post<ApiSuccess<ExpenseCommentDTO>>(
    `/api/groups/${groupId}/expenses/${expenseId}/comments`,
    { body },
  );
  return data.data;
}

export async function deleteExpenseComment(
  groupId: string,
  expenseId: string,
  commentId: string,
): Promise<void> {
  await apiClient.delete(`/api/groups/${groupId}/expenses/${expenseId}/comments/${commentId}`);
}

// Settlements (direct + two-step verification)
export async function fetchGroupSettlements(groupId: string): Promise<SettlementDTO[]> {
  const { data } = await apiClient.get<ApiSuccess<SettlementDTO[]>>(
    `/api/groups/${groupId}/settlements`,
  );
  return data.data;
}

export interface SettlementInputPayload {
  fromUserId: string;
  toUserId: string;
  amountPaise: number;
  reference?: string;
  note?: string;
  settledAt?: string;
}

export async function createSettlement(
  groupId: string,
  payload: SettlementInputPayload,
): Promise<SettlementDTO> {
  const { data } = await apiClient.post<ApiSuccess<SettlementDTO>>(
    `/api/groups/${groupId}/settlements`,
    payload,
  );
  return data.data;
}

export async function reportSettlementPayment(
  groupId: string,
  payload: SettlementInputPayload,
): Promise<SettlementDTO> {
  const { data } = await apiClient.post<ApiSuccess<SettlementDTO>>(
    `/api/groups/${groupId}/settlements/report-payment`,
    payload,
  );
  return data.data;
}

export async function confirmSettlement(
  groupId: string,
  settlementId: string,
): Promise<SettlementDTO> {
  const { data } = await apiClient.post<ApiSuccess<SettlementDTO>>(
    `/api/groups/${groupId}/settlements/${settlementId}/confirm`,
  );
  return data.data;
}

export async function cancelSettlement(
  groupId: string,
  settlementId: string,
): Promise<SettlementDTO> {
  const { data } = await apiClient.post<ApiSuccess<SettlementDTO>>(
    `/api/groups/${groupId}/settlements/${settlementId}/cancel`,
  );
  return data.data;
}

export async function deleteSettlement(groupId: string, settlementId: string): Promise<void> {
  await apiClient.delete(`/api/groups/${groupId}/settlements/${settlementId}`);
}

// Recurring
export async function fetchRecurringRules(groupId: string): Promise<RecurringRuleDTO[]> {
  const { data } = await apiClient.get<ApiSuccess<RecurringRuleDTO[]>>(
    `/api/groups/${groupId}/recurring`,
  );
  return data.data;
}

export async function createRecurringRule(
  groupId: string,
  payload: ExpenseInputPayload & { frequency: RecurringFrequency; nextDueDate?: string },
): Promise<RecurringRuleDTO> {
  const { data } = await apiClient.post<ApiSuccess<RecurringRuleDTO>>(
    `/api/groups/${groupId}/recurring`,
    payload,
  );
  return data.data;
}

export async function toggleRecurringRule(
  groupId: string,
  ruleId: string,
  active: boolean,
): Promise<RecurringRuleDTO> {
  const { data } = await apiClient.patch<ApiSuccess<RecurringRuleDTO>>(
    `/api/groups/${groupId}/recurring/${ruleId}`,
    { active },
  );
  return data.data;
}

export async function runRecurringRuleNow(
  groupId: string,
  ruleId: string,
): Promise<{ rule: RecurringRuleDTO; expenseId: string }> {
  const { data } = await apiClient.post<ApiSuccess<{ rule: RecurringRuleDTO; expenseId: string }>>(
    `/api/groups/${groupId}/recurring/${ruleId}/run`,
  );
  return data.data;
}

export async function deleteRecurringRule(groupId: string, ruleId: string): Promise<void> {
  await apiClient.delete(`/api/groups/${groupId}/recurring/${ruleId}`);
}

// Public share link
export async function fetchPublicStatement(token: string): Promise<PublicGroupStatement> {
  const { data } = await apiClient.get<ApiSuccess<PublicGroupStatement>>(
    `/api/public/statements/${token}`,
  );
  return data.data;
}
