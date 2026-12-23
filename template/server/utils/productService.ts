import { randomUUID } from 'node:crypto'
import type {
  Product,
  ProductListQuery,
  ProductWrite,
} from '#shared/schemas/product'
import type { Permission, Session } from '#shared/permissions'
import { HttpError } from './errors'
import type { ProductStore } from './store'

/**
 * Handler logic, framework-free so it is unit-testable without Nitro.
 * Every operation follows the same order:
 *   authorize -> tenant-scope -> act
 * (validation happens in the handler with the shared schema, before this).
 */

export function requirePermission(
  session: Session | null,
  permission: Permission,
): Session {
  if (!session) throw new HttpError(401, 'Unauthorized')
  if (!session.permissions.includes(permission)) {
    throw new HttpError(403, 'Forbidden')
  }
  return session
}

function scopedGet(store: ProductStore, session: Session, id: string): Product {
  const row = store.get(id)
  // 404, not 403, for another tenant's row: don't confirm existence.
  if (!row || row.tenantId !== session.tenantId) {
    throw new HttpError(404, 'Product not found')
  }
  return row
}

function assertSkuAvailable(
  store: ProductStore,
  session: Session,
  sku: string,
  exceptId?: string,
) {
  const clash = store
    .all()
    .some(
      (r) =>
        r.tenantId === session.tenantId && r.sku === sku && r.id !== exceptId,
    )
  if (clash) {
    // Uniqueness conflicts are 409, mapped to the field so the form
    // can render the error next to the input.
    throw new HttpError(409, 'SKU already exists', {
      sku: 'A product with this SKU already exists',
    })
  }
}

export function listProducts(
  store: ProductStore,
  session: Session | null,
  query: ProductListQuery,
): { data: Product[]; total: number } {
  const s = requirePermission(session, 'products:read')

  let rows = store.all().filter((r) => r.tenantId === s.tenantId)
  if (query.status) rows = rows.filter((r) => r.status === query.status)
  if (query.q) {
    const q = query.q.toLowerCase()
    rows = rows.filter(
      (r) => r.name.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q),
    )
  }

  // Enum-validated sort key mapped in code — never a free string.
  const key = query.sort
  rows.sort((a, b) => {
    const cmp =
      key === 'priceCents'
        ? a.priceCents - b.priceCents
        : String(a[key]).localeCompare(String(b[key]))
    return query.dir === 'asc' ? cmp : -cmp
  })

  const total = rows.length
  const start = (query.page - 1) * query.pageSize
  return { data: rows.slice(start, start + query.pageSize), total }
}

export function getProduct(
  store: ProductStore,
  session: Session | null,
  id: string,
): Product {
  const s = requirePermission(session, 'products:read')
  return scopedGet(store, s, id)
}

export function createProduct(
  store: ProductStore,
  session: Session | null,
  body: ProductWrite,
): Product {
  const s = requirePermission(session, 'products:write')
  assertSkuAvailable(store, s, body.sku)
  const now = new Date().toISOString()
  const product: Product = {
    ...body,
    id: `prod_${randomUUID().slice(0, 8)}`,
    tenantId: s.tenantId,
    createdAt: now,
    updatedAt: now,
  }
  store.insert(product)
  return product
}

export function updateProduct(
  store: ProductStore,
  session: Session | null,
  id: string,
  body: ProductWrite,
): Product {
  const s = requirePermission(session, 'products:write')
  const existing = scopedGet(store, s, id)
  assertSkuAvailable(store, s, body.sku, id)
  const updated: Product = {
    ...existing,
    ...body,
    id: existing.id,
    tenantId: existing.tenantId,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  }
  store.replace(updated)
  return updated
}

export function deleteProduct(
  store: ProductStore,
  session: Session | null,
  id: string,
): { ok: true } {
  const s = requirePermission(session, 'products:write')
  scopedGet(store, s, id)
  store.remove(id)
  return { ok: true }
}
