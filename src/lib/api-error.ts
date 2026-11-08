import { isAxiosError } from 'axios';

/**
 * Normalized shape of an API error, independent of axios internals.
 * `apiClient` rejects with this shape, so `catch (err)` / `onError(err)` receive an ApiError.
 * Use this everywhere instead of reaching into `error.response.data` manually.
 */
export interface ApiError {
  status?: number;
  code?: string;
  message: string;
  /** Field-level validation errors (HTTP 400), keyed by field name */
  errors?: Record<string, string>;
  /** Extra context from backend, e.g. `fields` for DUPLICATE_RESOURCE, counts for *_IN_USE */
  details?: ApiErrorDetails;
  /** Raw `detail` from the admin API error envelope `{code, message, detail}` */
  detail?: unknown;
}

export interface ApiErrorDetails {
  fields?: string[];
  [key: string]: unknown;
}

export const DEFAULT_ERROR_MESSAGE = 'Có lỗi xảy ra. Vui lòng thử lại.';

/** Picks a displayable message: `message` (string or list), else a string `detail`. */
function messageOf(data: Record<string, unknown>): string | undefined {
  const raw = data.message ?? data.detail;
  if (typeof raw === 'string' && raw) return raw;
  if (Array.isArray(raw) && raw.every((x) => typeof x === 'string')) return raw.join(', ');
  return undefined;
}

/** Builds an ApiError from a response body (any shape) and its HTTP status. */
export function toApiError(data: unknown, status?: number, fallback: string = DEFAULT_ERROR_MESSAGE): ApiError {
  if (typeof data === 'string' && data) return { status, message: data };
  if (!data || typeof data !== 'object') return { status, message: fallback };
  const body = data as Record<string, unknown>;
  return {
    status,
    code: typeof body.code === 'string' ? body.code : status ? `HTTP_${status}` : undefined,
    message: messageOf(body) ?? fallback,
    errors: body.errors as ApiError['errors'],
    details: body.details as ApiErrorDetails | undefined,
    detail: body.detail,
  };
}

function isApiError(error: unknown): error is ApiError {
  return (
    !!error &&
    typeof error === 'object' &&
    !(error instanceof Error) &&
    typeof (error as ApiError).message === 'string'
  );
}

export function parseApiError(
  error: unknown,
  fallback: string = DEFAULT_ERROR_MESSAGE,
): ApiError {
  // Already normalized by the apiClient response interceptor.
  if (isApiError(error)) {
    return { ...error, message: error.message || fallback };
  }

  if (isAxiosError(error)) {
    return toApiError(error.response?.data, error.response?.status, error.message || fallback);
  }

  if (error instanceof Error) {
    return { message: error.message || fallback };
  }

  return { message: fallback };
}

export function isNotFoundError(error: ApiError): boolean {
  return error.status === 404 || error.code === 'RESOURCE_NOT_FOUND';
}
