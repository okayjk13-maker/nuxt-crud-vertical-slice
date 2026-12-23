import type { H3Event } from 'h3'
import { createError, getQuery, readBody } from 'h3'
import type { z } from 'zod'
import { HttpError } from './errors'

/**
 * Validate with the shared schema and return 400 with field detail
 * the form can map back to inputs — never a flattened generic error.
 */
function parseOr400<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input)
  if (!result.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_form'
      fieldErrors[key] ??= issue.message
    }
    throw createError({
      statusCode: 400,
      statusMessage: 'Validation failed',
      data: { fieldErrors },
    })
  }
  return result.data
}

export async function readBodyOr400<T>(
  event: H3Event,
  schema: z.ZodType<T>,
): Promise<T> {
  return parseOr400(schema, await readBody(event))
}

export function getQueryOr400<T>(event: H3Event, schema: z.ZodType<T>): T {
  return parseOr400(schema, getQuery(event))
}

/** Translate service-layer HttpError into an h3 error with field detail. */
export function rethrowHttp(err: unknown): never {
  if (err instanceof HttpError) {
    throw createError({
      statusCode: err.statusCode,
      statusMessage: err.message,
      data: err.fieldErrors ? { fieldErrors: err.fieldErrors } : undefined,
    })
  }
  throw err
}
