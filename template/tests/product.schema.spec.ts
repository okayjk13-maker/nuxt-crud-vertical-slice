import { describe, expect, it } from 'vitest'
import {
  productListQuerySchema,
  productWriteSchema,
} from '../shared/schemas/product'

describe('productWriteSchema', () => {
  it('accepts a valid payload and defaults status to draft', () => {
    const parsed = productWriteSchema.parse({
      name: 'Aurora Desk Lamp',
      sku: 'SKU-1000',
      priceCents: 4999,
    })
    expect(parsed.status).toBe('draft')
  })

  it('rejects negative price, lowercase sku and empty name', () => {
    expect(
      productWriteSchema.safeParse({ name: 'x', sku: 'abc', priceCents: -1 })
        .success,
    ).toBe(false)
    expect(
      productWriteSchema.safeParse({ name: '  ', sku: 'SKU-1', priceCents: 1 })
        .success,
    ).toBe(false)
  })

  it('rejects float money', () => {
    expect(
      productWriteSchema.safeParse({ name: 'x', sku: 'SKU-1', priceCents: 9.99 })
        .success,
    ).toBe(false)
  })
})

describe('productListQuerySchema', () => {
  it('coerces strings and applies defaults', () => {
    expect(productListQuerySchema.parse({ page: '2' })).toMatchObject({
      page: 2,
      pageSize: 20,
      sort: 'createdAt',
      dir: 'desc',
    })
  })

  it('rejects non-allowlisted sort keys', () => {
    expect(productListQuerySchema.safeParse({ sort: 'tenantId' }).success).toBe(false)
  })

  it('caps pageSize', () => {
    expect(productListQuerySchema.safeParse({ pageSize: '10000' }).success).toBe(false)
  })
})
