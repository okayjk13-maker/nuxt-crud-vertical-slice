import { z } from 'zod'

/**
 * One schema, shared by the form, the Nitro handlers, and the tests.
 * Never define the same fields twice — they drift, and the drift is a bug.
 */

export const productStatus = z.enum(['draft', 'active', 'archived'])
export type ProductStatus = z.infer<typeof productStatus>

export const productWriteSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  sku: z
    .string()
    .trim()
    .regex(/^[A-Z0-9-]+$/, 'Uppercase letters, digits and dashes only'),
  // Money is integer minor units, never floats. Format at render time only.
  priceCents: z.number().int().min(0, 'Price cannot be negative'),
  status: productStatus.default('draft'),
})
export type ProductWrite = z.infer<typeof productWriteSchema>

export const productSchema = productWriteSchema.extend({
  id: z.string(),
  tenantId: z.string(),
  createdAt: z.string(), // ISO string over the wire, never a Date object
  updatedAt: z.string(),
})
export type Product = z.infer<typeof productSchema>

/**
 * List query. Sort/filter fields are enums, not free strings:
 * this schema is the allowlist, so an arbitrary `sort` value can
 * never reach the query builder.
 */
export const productListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(['name', 'priceCents', 'createdAt']).default('createdAt'),
  dir: z.enum(['asc', 'desc']).default('desc'),
  q: z.string().trim().max(100).optional(),
  status: productStatus.optional(),
})
export type ProductListQuery = z.infer<typeof productListQuerySchema>
