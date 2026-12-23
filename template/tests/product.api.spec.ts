import { beforeEach, describe, expect, it } from 'vitest'
import { sessionForRole } from '../shared/permissions'
import { productListQuerySchema } from '../shared/schemas/product'
import { HttpError } from '../server/utils/errors'
import {
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  updateProduct,
} from '../server/utils/productService'
import { createStore, type ProductStore } from '../server/utils/store'

const admin = sessionForRole('admin')
const viewer = sessionForRole('viewer')
const guest = sessionForRole('guest')

let store: ProductStore
beforeEach(() => {
  store = createStore()
})

function statusOf(fn: () => unknown): number {
  try {
    fn()
  }
  catch (err) {
    if (err instanceof HttpError) return err.statusCode
    throw err
  }
  throw new Error('expected function to throw')
}

const query = (patch: Record<string, string> = {}) =>
  productListQuerySchema.parse(patch)

describe('authorization', () => {
  it('unauthenticated -> 401, read-only role writing -> 403', () => {
    expect(statusOf(() => listProducts(store, guest, query()))).toBe(401)
    expect(
      statusOf(() =>
        createProduct(store, viewer, {
          name: 'x',
          sku: 'SKU-X',
          priceCents: 1,
          status: 'draft',
        }),
      ),
    ).toBe(403)
  })

  it('viewer can read', () => {
    expect(listProducts(store, viewer, query()).total).toBeGreaterThan(0)
  })
})

describe('tenant scoping', () => {
  it('list never includes another tenant\'s rows', () => {
    const { data, total } = listProducts(store, admin, query({ pageSize: '100' }))
    expect(data.every((r) => r.tenantId === 'demo-tenant')).toBe(true)
    expect(total).toBe(data.length)
  })

  it('cross-tenant id -> 404 on get/update/delete, row untouched', () => {
    expect(statusOf(() => getProduct(store, admin, 'prod_other_001'))).toBe(404)
    expect(
      statusOf(() =>
        updateProduct(store, admin, 'prod_other_001', {
          name: 'hijack',
          sku: 'SKU-HIJACK',
          priceCents: 1,
          status: 'active',
        }),
      ),
    ).toBe(404)
    expect(statusOf(() => deleteProduct(store, admin, 'prod_other_001'))).toBe(404)
    expect(store.get('prod_other_001')?.name).toBe('Other Tenant Secret Product')
  })
})

describe('list behavior', () => {
  it('paginates and reports total', () => {
    const page1 = listProducts(store, admin, query({ pageSize: '10' }))
    const page2 = listProducts(store, admin, query({ pageSize: '10', page: '2' }))
    expect(page1.data).toHaveLength(10)
    expect(page1.total).toBeGreaterThan(10)
    expect(page1.data[0]?.id).not.toBe(page2.data[0]?.id)
  })

  it('filters by status and search, sorts by enum key', () => {
    const drafts = listProducts(
      store,
      admin,
      query({ status: 'draft', pageSize: '100' }),
    )
    expect(drafts.data.every((r) => r.status === 'draft')).toBe(true)

    const searched = listProducts(store, admin, query({ q: 'aurora' }))
    expect(searched.data.map((r) => r.name)).toContain('Aurora Desk Lamp')

    const byPrice = listProducts(
      store,
      admin,
      query({ sort: 'priceCents', dir: 'asc', pageSize: '100' }),
    )
    const prices = byPrice.data.map((r) => r.priceCents)
    expect(prices).toEqual([...prices].sort((a, b) => a - b))
  })
})

describe('mutations', () => {
  it('creates, updates and deletes within the tenant', () => {
    const created = createProduct(store, admin, {
      name: 'New Thing',
      sku: 'SKU-NEW-1',
      priceCents: 2500,
      status: 'draft',
    })
    expect(created.tenantId).toBe('demo-tenant')

    const updated = updateProduct(store, admin, created.id, {
      name: 'New Thing v2',
      sku: 'SKU-NEW-1',
      priceCents: 3000,
      status: 'active',
    })
    expect(updated.name).toBe('New Thing v2')
    expect(updated.createdAt).toBe(created.createdAt)

    expect(deleteProduct(store, admin, created.id)).toEqual({ ok: true })
    expect(statusOf(() => getProduct(store, admin, created.id))).toBe(404)
  })

  it('duplicate SKU -> 409 with field error', () => {
    try {
      createProduct(store, admin, {
        name: 'Copycat',
        sku: 'SKU-1000',
        priceCents: 1,
        status: 'draft',
      })
      expect.unreachable()
    }
    catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).statusCode).toBe(409)
      expect((err as HttpError).fieldErrors?.sku).toBeTruthy()
    }
  })

  it('keeping your own SKU on update is not a conflict', () => {
    const existing = listProducts(store, admin, query({ pageSize: '1' })).data[0]!
    const updated = updateProduct(store, admin, existing.id, {
      name: existing.name,
      sku: existing.sku,
      priceCents: existing.priceCents,
      status: existing.status,
    })
    expect(updated.id).toBe(existing.id)
  })
})
