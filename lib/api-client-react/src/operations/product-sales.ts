import { useMutation, useQuery } from "@tanstack/react-query";
import type { MutationFunction, QueryFunction, UseMutationOptions, UseMutationResult, UseQueryOptions, UseQueryResult } from "@tanstack/react-query";
import { customFetch } from "../custom-fetch";
import type { ErrorType } from "../custom-fetch";
import type { Product, SuccessResponse } from "../generated/api.schemas";
type SecondParameter<T extends (...args: never[]) => unknown> = Parameters<T>[1];

/**
 * @summary Update a product
 */
export const getUpdateProductUrl = (id: number) => {
  return `/api/products/${id}`;
};

export const updateProduct = async (
  id: number,
  data: { name: string; price: number; stock: number },
  options?: RequestInit,
): Promise<Product> => {
  return customFetch<Product>(getUpdateProductUrl(id), {
    ...options,
    method: "PATCH",
    body: JSON.stringify(data),
  });
};

export const getUpdateProductMutationOptions = <
  TError = ErrorType<unknown>,
  TContext = unknown,
>(options?: {
  mutation?: UseMutationOptions<
    Awaited<ReturnType<typeof updateProduct>>,
    TError,
    { id: number; data: { name: string; price: number; stock: number } },
    TContext
  >;
  request?: SecondParameter<typeof customFetch>;
}): UseMutationOptions<
  Awaited<ReturnType<typeof updateProduct>>,
  TError,
  { id: number; data: { name: string; price: number; stock: number } },
  TContext
> => {
  const mutationKey = ["updateProduct"];
  const { mutation: mutationOptions, request: requestOptions } = options
    ? options.mutation &&
      "mutationKey" in options.mutation &&
      options.mutation.mutationKey
      ? options
      : { ...options, mutation: { ...options.mutation, mutationKey } }
    : { mutation: { mutationKey }, request: undefined };

  const mutationFn: MutationFunction<
    Awaited<ReturnType<typeof updateProduct>>,
    { id: number; data: { name: string; price: number; stock: number } }
  > = (props) => {
    const { id, data } = props ?? {};
    return updateProduct(id, data, requestOptions);
  };

  return { mutationFn, ...mutationOptions };
};

export const useUpdateProduct = <
  TError = ErrorType<unknown>,
  TContext = unknown,
>(options?: {
  mutation?: UseMutationOptions<
    Awaited<ReturnType<typeof updateProduct>>,
    TError,
    { id: number; data: { name: string; price: number; stock: number } },
    TContext
  >;
  request?: SecondParameter<typeof customFetch>;
}): UseMutationResult<
  Awaited<ReturnType<typeof updateProduct>>,
  TError,
  { id: number; data: { name: string; price: number; stock: number } },
  TContext
> => {
  return useMutation(getUpdateProductMutationOptions(options));
};

/**
 * @summary Delete a sale
 */
export const getDeleteSaleUrl = (id: number) => {
  return `/api/sales/${id}`;
};

export const deleteSale = async (
  id: number,
  options?: RequestInit,
): Promise<SuccessResponse> => {
  return customFetch<SuccessResponse>(getDeleteSaleUrl(id), {
    ...options,
    method: "DELETE",
  });
};

export const getDeleteSaleMutationOptions = <
  TError = ErrorType<unknown>,
  TContext = unknown,
>(options?: {
  mutation?: UseMutationOptions<
    Awaited<ReturnType<typeof deleteSale>>,
    TError,
    { id: number },
    TContext
  >;
  request?: SecondParameter<typeof customFetch>;
}): UseMutationOptions<
  Awaited<ReturnType<typeof deleteSale>>,
  TError,
  { id: number },
  TContext
> => {
  const mutationKey = ["deleteSale"];
  const { mutation: mutationOptions, request: requestOptions } = options
    ? options.mutation &&
      "mutationKey" in options.mutation &&
      options.mutation.mutationKey
      ? options
      : { ...options, mutation: { ...options.mutation, mutationKey } }
    : { mutation: { mutationKey }, request: undefined };

  const mutationFn: MutationFunction<
    Awaited<ReturnType<typeof deleteSale>>,
    { id: number }
  > = (props) => {
    const { id } = props ?? {};
    return deleteSale(id, requestOptions);
  };

  return { mutationFn, ...mutationOptions };
};

export type DeleteSaleMutationResult = NonNullable<
  Awaited<ReturnType<typeof deleteSale>>
>;

export type DeleteSaleMutationError = ErrorType<unknown>;

export const useDeleteSale = <
  TError = ErrorType<unknown>,
  TContext = unknown,
>(options?: {
  mutation?: UseMutationOptions<
    Awaited<ReturnType<typeof deleteSale>>,
    TError,
    { id: number },
    TContext
  >;
  request?: SecondParameter<typeof customFetch>;
}): UseMutationResult<
  Awaited<ReturnType<typeof deleteSale>>,
  TError,
  { id: number },
  TContext
> => {
  return useMutation(getDeleteSaleMutationOptions(options));
};

