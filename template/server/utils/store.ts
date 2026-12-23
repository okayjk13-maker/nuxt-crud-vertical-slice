import type { Product, ProductStatus } from '#shared/schemas/product'
import { DEMO_TENANT_ID } from '#shared/permissions'

/**
 * In-memory data layer so the template runs with zero setup.
 * Swap this module for your ORM (Drizzle/Prisma/...) — the service
 * layer only depends on these functions, and every query stays
 * tenant-scoped there.
 */

const NAMES = [
  'Aurora Desk Lamp', 'Breeze Office Chair', 'Cobalt Notebook Set',
  'Drift Wireless Mouse', 'Ember Pour-Over Kettle', 'Fjord Water Bottle',
  'Grain Cutting Board', 'Harbor Backpack', 'Ion USB-C Hub',
  'Juniper Candle', 'Kite Laptop Stand', 'Lumen Light Bar',
  'Mesa Side Table', 'Nimbus Keyboard', 'Onyx Phone Stand',
  'Pine Storage Box', 'Quartz Wall Clock', 'Ridge Trail Shoes',
  'Sable Wallet', 'Tide Beach Towel', 'Umbra Sunglasses',
  'Vale Plant Pot', 'Willow Throw Blanket', 'Xenon Bike Light',
  'Yarrow Tea Set', 'Zephyr Desk Fan', 'Atlas Travel Mug',
  'Birch Coat Rack', 'Cinder Fire Pit', 'Delta Yoga Mat',
  'Echo Bluetooth Speaker', 'Flint Multi-Tool', 'Grove Garden Kit',
  'Halo Ring Light', 'Iris Photo Frame', 'Jolt Espresso Cup',
  'Karma Incense Holder', 'Lagoon Pool Float', 'Mist Humidifier',
  'Nova Star Projector', 'Oasis Diffuser', 'Pulse Fitness Band',
  'Quest Board Game', 'Rune Bookends', 'Summit Waterproof Jacket',
  'Tempo Metronome', 'Urban Tote Bag', 'Vapor Steam Iron',
  'Wave Surf Wax', 'Yield Measuring Set', 'Zen Meditation Cushion',
  'Alpine Gloves', 'Beacon Lantern', 'Canyon Hiking Poles',
  'Dune Picnic Blanket', 'Elm Bookshelf', 'Fern Terrarium',
]

const STATUSES: ProductStatus[] = ['active', 'active', 'draft', 'archived']

function seed(): Product[] {
  const base = Date.UTC(2026, 0, 1)
  const rows: Product[] = NAMES.map((name, i) => ({
    id: `prod_${String(i + 1).padStart(3, '0')}`,
    tenantId: DEMO_TENANT_ID,
    name,
    sku: `SKU-${1000 + i}`,
    priceCents: 999 + ((i * 137) % 9000),
    status: STATUSES[i % STATUSES.length]!,
    createdAt: new Date(base + i * 86_400_000).toISOString(),
    updatedAt: new Date(base + i * 86_400_000).toISOString(),
  }))
  // Rows belonging to another tenant: they must never leak into
  // list results, and direct access by id must 404 (not 403).
  rows.push(
    {
      id: 'prod_other_001',
      tenantId: 'other-tenant',
      name: 'Other Tenant Secret Product',
      sku: 'SKU-9999',
      priceCents: 12345,
      status: 'active',
      createdAt: new Date(base).toISOString(),
      updatedAt: new Date(base).toISOString(),
    },
    {
      id: 'prod_other_002',
      tenantId: 'other-tenant',
      name: 'Other Tenant Draft',
      sku: 'SKU-9998',
      priceCents: 500,
      status: 'draft',
      createdAt: new Date(base).toISOString(),
      updatedAt: new Date(base).toISOString(),
    },
  )
  return rows
}

export interface ProductStore {
  all(): Product[]
  get(id: string): Product | undefined
  insert(product: Product): void
  replace(product: Product): void
  remove(id: string): void
}

export function createStore(rows: Product[] = seed()): ProductStore {
  const byId = new Map(rows.map((r) => [r.id, { ...r }]))
  return {
    all: () => [...byId.values()].map((r) => ({ ...r })),
    get: (id) => {
      const row = byId.get(id)
      return row ? { ...row } : undefined
    },
    insert: (product) => void byId.set(product.id, { ...product }),
    replace: (product) => void byId.set(product.id, { ...product }),
    remove: (id) => void byId.delete(id),
  }
}

/** Singleton for the running server; tests create their own store. */
export const store: ProductStore = createStore()
