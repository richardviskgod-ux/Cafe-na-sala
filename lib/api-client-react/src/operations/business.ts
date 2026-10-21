import { useMutation, useQuery } from "@tanstack/react-query";
import type { MutationFunction, QueryFunction, UseMutationOptions, UseMutationResult, UseQueryOptions, UseQueryResult } from "@tanstack/react-query";
import { customFetch } from "../custom-fetch";
import type { ErrorType } from "../custom-fetch";
import type { Product, SuccessResponse } from "../generated/api.schemas";
type SecondParameter<T extends (...args: never[]) => unknown> = Parameters<T>[1];

// ─── Cash Flow ────────────────────────────────────────────────────────────────

export type CashFlowEntry = {
  id: number; type: string; amount: number; description: string;
  paymentMethod: string; category: string | null; source: string | null;
  date: string; dateFormatted: string;
};

export const getListCashFlowUrl = () => `/api/cashflow`;
export const getListCashFlowQueryKey = () => [`/api/cashflow`] as const;

export const useListCashFlow = <TData = CashFlowEntry[]>(
  options?: { query?: UseQueryOptions<CashFlowEntry[], ErrorType<unknown>, TData> }
): UseQueryResult<TData, ErrorType<unknown>> => {
  const { query: queryOptions } = options ?? {};
  const queryKey = queryOptions?.queryKey ?? getListCashFlowQueryKey();
  const queryFn: QueryFunction<CashFlowEntry[]> = ({ signal }) =>
    customFetch<CashFlowEntry[]>(getListCashFlowUrl(), { signal });
  return useQuery({ queryKey, queryFn, ...queryOptions } as UseQueryOptions<CashFlowEntry[], ErrorType<unknown>, TData>) as UseQueryResult<TData, ErrorType<unknown>>;
};

export const useCreateCashFlow = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<CashFlowEntry, TError, { data: Omit<CashFlowEntry, "id" | "date" | "dateFormatted"> }, TContext> }
): UseMutationResult<CashFlowEntry, TError, { data: Omit<CashFlowEntry, "id" | "date" | "dateFormatted"> }, TContext> => {
  return useMutation({
    mutationKey: ["createCashFlow"],
    mutationFn: ({ data }) => customFetch<CashFlowEntry>(getListCashFlowUrl(), { method: "POST", body: JSON.stringify(data) }),
    ...options?.mutation,
  });
};

export const useDeleteCashFlow = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<{ success: boolean }, TError, { id: number }, TContext> }
): UseMutationResult<{ success: boolean }, TError, { id: number }, TContext> => {
  return useMutation({
    mutationKey: ["deleteCashFlow"],
    mutationFn: ({ id }) => customFetch<{ success: boolean }>(`/api/cashflow/${id}`, { method: "DELETE" }),
    ...options?.mutation,
  });
};

// ─── Calendar Events ──────────────────────────────────────────────────────────

export type CalendarEventEntry = {
  id: number; title: string; amount: number | null; type: string;
  notes: string | null; date: string; dateFormatted: string;
};

export const getListEventsUrl = () => `/api/events`;
export const getListEventsQueryKey = () => [`/api/events`] as const;

export const useListEvents = <TData = CalendarEventEntry[]>(
  options?: { query?: UseQueryOptions<CalendarEventEntry[], ErrorType<unknown>, TData> }
): UseQueryResult<TData, ErrorType<unknown>> => {
  const { query: queryOptions } = options ?? {};
  const queryKey = queryOptions?.queryKey ?? getListEventsQueryKey();
  const queryFn: QueryFunction<CalendarEventEntry[]> = ({ signal }) =>
    customFetch<CalendarEventEntry[]>(getListEventsUrl(), { signal });
  return useQuery({ queryKey, queryFn, ...queryOptions } as UseQueryOptions<CalendarEventEntry[], ErrorType<unknown>, TData>) as UseQueryResult<TData, ErrorType<unknown>>;
};

export const useCreateEvent = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<CalendarEventEntry, TError, { data: Omit<CalendarEventEntry, "id" | "dateFormatted"> }, TContext> }
): UseMutationResult<CalendarEventEntry, TError, { data: Omit<CalendarEventEntry, "id" | "dateFormatted"> }, TContext> => {
  return useMutation({
    mutationKey: ["createEvent"],
    mutationFn: ({ data }) => customFetch<CalendarEventEntry>(getListEventsUrl(), { method: "POST", body: JSON.stringify(data) }),
    ...options?.mutation,
  });
};

export const useDeleteEvent = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<{ success: boolean }, TError, { id: number }, TContext> }
): UseMutationResult<{ success: boolean }, TError, { id: number }, TContext> => {
  return useMutation({
    mutationKey: ["deleteEvent"],
    mutationFn: ({ id }) => customFetch<{ success: boolean }>(`/api/events/${id}`, { method: "DELETE" }),
    ...options?.mutation,
  });
};

// ─── Sellers ─────────────────────────────────────────────────────────────────

export type SellerEntry = {
  id: number; name: string; email: string | null; phone: string | null;
  commissionRate: number; createdAt: string;
};

export const getListSellersQueryKey = () => [`/api/sellers`] as const;

export const useListSellers = <TData = SellerEntry[]>(
  options?: { query?: UseQueryOptions<SellerEntry[], ErrorType<unknown>, TData> }
): UseQueryResult<TData, ErrorType<unknown>> => {
  const { query: queryOptions } = options ?? {};
  const queryKey = queryOptions?.queryKey ?? getListSellersQueryKey();
  const queryFn: QueryFunction<SellerEntry[]> = ({ signal }) =>
    customFetch<SellerEntry[]>(`/api/sellers`, { signal });
  return useQuery({ queryKey, queryFn, ...queryOptions } as UseQueryOptions<SellerEntry[], ErrorType<unknown>, TData>) as UseQueryResult<TData, ErrorType<unknown>>;
};

export const useCreateSeller = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<SellerEntry, TError, { data: Omit<SellerEntry, "id" | "createdAt"> }, TContext> }
): UseMutationResult<SellerEntry, TError, { data: Omit<SellerEntry, "id" | "createdAt"> }, TContext> => {
  return useMutation({
    mutationKey: ["createSeller"],
    mutationFn: ({ data }) => customFetch<SellerEntry>(`/api/sellers`, { method: "POST", body: JSON.stringify(data) }),
    ...options?.mutation,
  });
};

export const useUpdateSeller = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<SellerEntry, TError, { id: number; data: Partial<Omit<SellerEntry, "id" | "createdAt">> }, TContext> }
): UseMutationResult<SellerEntry, TError, { id: number; data: Partial<Omit<SellerEntry, "id" | "createdAt">> }, TContext> => {
  return useMutation({
    mutationKey: ["updateSeller"],
    mutationFn: ({ id, data }) => customFetch<SellerEntry>(`/api/sellers/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    ...options?.mutation,
  });
};

export const useDeleteSeller = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<{ success: boolean }, TError, { id: number }, TContext> }
): UseMutationResult<{ success: boolean }, TError, { id: number }, TContext> => {
  return useMutation({
    mutationKey: ["deleteSeller"],
    mutationFn: ({ id }) => customFetch<{ success: boolean }>(`/api/sellers/${id}`, { method: "DELETE" }),
    ...options?.mutation,
  });
};

// ─── Bills (Contas a Pagar/Receber) ──────────────────────────────────────────

export type BillEntry = {
  id: number; type: string; description: string; amount: number;
  dueDate: string; dueDateFormatted: string; paidAt: string | null;
  category: string | null; clientName: string | null; notes: string | null; overdue: boolean;
};

export const getListBillsQueryKey = () => [`/api/bills`] as const;

export const useListBills = <TData = BillEntry[]>(
  options?: { query?: UseQueryOptions<BillEntry[], ErrorType<unknown>, TData> }
): UseQueryResult<TData, ErrorType<unknown>> => {
  const { query: queryOptions } = options ?? {};
  const queryKey = queryOptions?.queryKey ?? getListBillsQueryKey();
  const queryFn: QueryFunction<BillEntry[]> = ({ signal }) =>
    customFetch<BillEntry[]>(`/api/bills`, { signal });
  return useQuery({ queryKey, queryFn, ...queryOptions } as UseQueryOptions<BillEntry[], ErrorType<unknown>, TData>) as UseQueryResult<TData, ErrorType<unknown>>;
};

export const useCreateBill = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<BillEntry, TError, { data: Partial<BillEntry> }, TContext> }
): UseMutationResult<BillEntry, TError, { data: Partial<BillEntry> }, TContext> => {
  return useMutation({
    mutationKey: ["createBill"],
    mutationFn: ({ data }) => customFetch<BillEntry>(`/api/bills`, { method: "POST", body: JSON.stringify(data) }),
    ...options?.mutation,
  });
};

export const useMarkBillPaid = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<BillEntry, TError, { id: number; unpay?: boolean }, TContext> }
): UseMutationResult<BillEntry, TError, { id: number; unpay?: boolean }, TContext> => {
  return useMutation({
    mutationKey: ["markBillPaid"],
    mutationFn: ({ id, unpay }) => customFetch<BillEntry>(`/api/bills/${id}/${unpay ? "unpay" : "pay"}`, { method: "PATCH" }),
    ...options?.mutation,
  });
};

export const useDeleteBill = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<{ success: boolean }, TError, { id: number }, TContext> }
): UseMutationResult<{ success: boolean }, TError, { id: number }, TContext> => {
  return useMutation({
    mutationKey: ["deleteBill"],
    mutationFn: ({ id }) => customFetch<{ success: boolean }>(`/api/bills/${id}`, { method: "DELETE" }),
    ...options?.mutation,
  });
};

// ─── Quotes (Propostas/Orçamentos) ───────────────────────────────────────────

export type QuoteItem = { description: string; quantity: number; unitPrice: number };
export type QuoteEntry = {
  id: number; clientName: string; title: string; items: QuoteItem[];
  notes: string | null; validUntil: string | null; validUntilFormatted: string | null;
  status: string; createdAt: string; createdAtFormatted: string; total: number;
};

export const getListQuotesQueryKey = () => [`/api/quotes`] as const;

export const useListQuotes = <TData = QuoteEntry[]>(
  options?: { query?: UseQueryOptions<QuoteEntry[], ErrorType<unknown>, TData> }
): UseQueryResult<TData, ErrorType<unknown>> => {
  const { query: queryOptions } = options ?? {};
  const queryKey = queryOptions?.queryKey ?? getListQuotesQueryKey();
  const queryFn: QueryFunction<QuoteEntry[]> = ({ signal }) =>
    customFetch<QuoteEntry[]>(`/api/quotes`, { signal });
  return useQuery({ queryKey, queryFn, ...queryOptions } as UseQueryOptions<QuoteEntry[], ErrorType<unknown>, TData>) as UseQueryResult<TData, ErrorType<unknown>>;
};

export const useCreateQuote = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<QuoteEntry, TError, { data: Omit<QuoteEntry, "id" | "createdAt" | "createdAtFormatted" | "total" | "validUntilFormatted"> }, TContext> }
): UseMutationResult<QuoteEntry, TError, { data: Omit<QuoteEntry, "id" | "createdAt" | "createdAtFormatted" | "total" | "validUntilFormatted"> }, TContext> => {
  return useMutation({
    mutationKey: ["createQuote"],
    mutationFn: ({ data }) => customFetch<QuoteEntry>(`/api/quotes`, { method: "POST", body: JSON.stringify(data) }),
    ...options?.mutation,
  });
};

export const useUpdateQuoteStatus = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<QuoteEntry, TError, { id: number; status: string }, TContext> }
): UseMutationResult<QuoteEntry, TError, { id: number; status: string }, TContext> => {
  return useMutation({
    mutationKey: ["updateQuoteStatus"],
    mutationFn: ({ id, status }) => customFetch<QuoteEntry>(`/api/quotes/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
    ...options?.mutation,
  });
};

export const useDeleteQuote = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<{ success: boolean }, TError, { id: number }, TContext> }
): UseMutationResult<{ success: boolean }, TError, { id: number }, TContext> => {
  return useMutation({
    mutationKey: ["deleteQuote"],
    mutationFn: ({ id }) => customFetch<{ success: boolean }>(`/api/quotes/${id}`, { method: "DELETE" }),
    ...options?.mutation,
  });
};

// ─── Orders (Ordens de Serviço) ───────────────────────────────────────────────

export type ServiceOrderEntry = {
  id: number; clientId: number | null; clientName: string; device: string;
  problem: string; service: string; price: number; status: string;
  notes: string | null; createdAt: string; createdAtFormatted: string;
};

export const getListOrdersQueryKey = () => [`/api/orders`] as const;

export const useListOrders = <TData = ServiceOrderEntry[]>(
  options?: { query?: UseQueryOptions<ServiceOrderEntry[], ErrorType<unknown>, TData> }
): UseQueryResult<TData, ErrorType<unknown>> => {
  const { query: queryOptions } = options ?? {};
  const queryKey = queryOptions?.queryKey ?? getListOrdersQueryKey();
  const queryFn: QueryFunction<ServiceOrderEntry[]> = ({ signal }) =>
    customFetch<ServiceOrderEntry[]>(`/api/orders`, { signal });
  return useQuery({ queryKey, queryFn, ...queryOptions } as UseQueryOptions<ServiceOrderEntry[], ErrorType<unknown>, TData>) as UseQueryResult<TData, ErrorType<unknown>>;
};

export const useCreateOrder = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<ServiceOrderEntry, TError, { data: Partial<ServiceOrderEntry> }, TContext> }
): UseMutationResult<ServiceOrderEntry, TError, { data: Partial<ServiceOrderEntry> }, TContext> => {
  return useMutation({
    mutationKey: ["createOrder"],
    mutationFn: ({ data }) => customFetch<ServiceOrderEntry>(`/api/orders`, { method: "POST", body: JSON.stringify(data) }),
    ...options?.mutation,
  });
};

export const useUpdateOrderStatus = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<ServiceOrderEntry, TError, { id: number; status: string }, TContext> }
): UseMutationResult<ServiceOrderEntry, TError, { id: number; status: string }, TContext> => {
  return useMutation({
    mutationKey: ["updateOrderStatus"],
    mutationFn: ({ id, status }) => customFetch<ServiceOrderEntry>(`/api/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
    ...options?.mutation,
  });
};

export const useDeleteOrder = <TError = ErrorType<unknown>, TContext = unknown>(
  options?: { mutation?: UseMutationOptions<{ success: boolean }, TError, { id: number }, TContext> }
): UseMutationResult<{ success: boolean }, TError, { id: number }, TContext> => {
  return useMutation({
    mutationKey: ["deleteOrder"],
    mutationFn: ({ id }) => customFetch<{ success: boolean }>(`/api/orders/${id}`, { method: "DELETE" }),
    ...options?.mutation,
  });
};
