---
name: nuxt-crud-vertical-slice
description: >-
  Use when building or reviewing an admin/enterprise CRUD resource in Nuxt 4 with Nuxt UI — a list table plus create/edit form backed by Nitro API routes. Covers the full vertical slice end to end: one shared schema, server-side validation and permission checks, URL-synced table state (pagination/filter/sort), form dirty-checking, optimistic updates with rollback, and tests. Trigger on requests like "add a products admin page", "build CRUD for X", "data table with filters", or when generated CRUD code duplicates validation, loses table state on refresh, or trusts client-side permissions.
---

# Nuxt 4 Enterprise CRUD — Vertical Slice

One resource, end to end, with one set of conventions. The failure mode this
skill prevents is not bad syntax — it is a slice that *looks* done but breaks
in production: validation defined twice and drifting, table state lost on
refresh or unshareable by link, forms that silently discard edits, optimistic
updates with no rollback, and "permissions" that only hide buttons while the
API accepts anyone.

Stack assumed: Nuxt 4 (`app/` source dir), Nuxt UI, Zod (or Valibot — same
shape), Nitro server routes, TypeScript strict. Check `package.json` for the
actual Nuxt UI major version before using component props; v3→v4 renamed
several. Match the existing codebase when it demonstrably uses a different
convention, and say so instead of silently mixing styles.

The running example is a `products` resource. Substitute the real resource
name everywhere; keep the structure identical across resources — consistency
across slices is the point.

## 0. Non-negotiables

1. **One schema, shared.** The resource schema lives in `shared/schemas/` and
   is imported by the form, the Nitro handlers, and the tests. Never define
   the same fields twice (once in the form, once on the server) — they drift,
   and the drift is a bug report.
2. **Server validation is the gate; client validation is UX.** Every mutating
   handler re-validates with the shared schema. A payload that bypasses the
   UI must fail identically.
3. **Permissions are enforced on the server.** Hiding a button is decoration.
   Every handler checks the session's permission for that resource/action
   before touching data.
4. **Table state lives in the URL.** Page, page size, sort, and filters are
   query params. Refresh, back-button, and shared links must reproduce the
   exact table. Component-local state for these is a defect.
5. **No silent data loss.** Dirty forms warn before navigation; failed saves
   keep user input; optimistic updates roll back visibly on error.
6. **Composition API + strict TS.** `<script setup lang="ts">` only, no
   Options API, no `any`, no casts to silence errors. Server data lives in
   the fetch layer — do not copy it into Pinia.

## 1. Slice layout

```
shared/
  schemas/product.ts        # Zod schema + inferred types + list-query schema
  permissions.ts            # permission keys, shared by UI guards and server
app/
  pages/admin/products/
    index.vue               # table page (URL-synced state)
    [id].vue                # edit page (or create.vue) — form page
  components/admin/ProductForm.vue
  composables/useProductList.ts   # keyed fetch wrapper (optional but preferred)
  middleware/permission.ts        # route guard (UX layer only)
server/
  api/admin/products/
    index.get.ts            # list: validated query -> { data, total }
    index.post.ts           # create
    [id].get.ts
    [id].put.ts
    [id].delete.ts
  utils/requirePermission.ts
tests/
  product.schema.spec.ts
  product.api.spec.ts
```

Rules:

- One folder per resource on both sides. Do not scatter a resource's pages,
  components, and handlers across unrelated directories.
- The list endpoint returns `{ data, total }` — always. A bare array makes
  server-side pagination impossible to add later without breaking clients.
- IDs in URLs are opaque strings. Never expose auto-increment integers if the
  resource is tenant-scoped; and always scope queries by tenant/owner on the
  server (see §3).

## 2. Schema first

Define three schemas per resource: the entity, the write payload (create =
update unless they genuinely differ), and the list query.

```ts
// shared/schemas/product.ts
import { z } from 'zod'

export const productStatus = z.enum(['draft', 'active', 'archived'])

export const productWriteSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  sku: z.string().trim().regex(/^[A-Z0-9-]+$/, 'Uppercase letters, digits, dashes'),
  priceCents: z.number().int().min(0),
  status: productStatus.default('draft'),
})
export type ProductWrite = z.infer<typeof productWriteSchema>

export const productSchema = productWriteSchema.extend({
  id: z.string(),
  createdAt: z.string(),   // ISO string over the wire, never a Date object
  updatedAt: z.string(),
})
export type Product = z.infer<typeof productSchema>

export const productListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(['name', 'priceCents', 'createdAt']).default('createdAt'),
  dir: z.enum(['asc', 'desc']).default('desc'),
  q: z.string().trim().max(100).optional(),
  status: productStatus.optional(),
})
export type ProductListQuery = z.infer<typeof productListQuerySchema>
```

Rules:

- **Money is integer minor units** (`priceCents`), never floats. Format at
  render time only.
- **Sort/filter fields are enums, not free strings.** The query schema is the
  allowlist; an arbitrary `sort` value must never reach the query builder.

```ts
// ❌ BAD: client controls the ORDER BY column — injection / error surface
const rows = await db.select().from(products).orderBy(sql.raw(query.sort))

// ✅ GOOD: enum-validated key mapped to a column in code
const sortColumns = { name: products.name, priceCents: products.priceCents, createdAt: products.createdAt }
const rows = await db.select().from(products).orderBy(
  query.dir === 'asc' ? asc(sortColumns[query.sort]) : desc(sortColumns[query.sort]),
)
```

- **Coerce at the boundary.** Query params arrive as strings; `z.coerce` in
  the list schema, not `Number(...)` sprinkled through handlers.
- Defaults live in the schema (`.default(...)`), so client and server agree
  on what an omitted param means.

## 3. Nitro handlers: validate → authorize → scope → act

Every handler follows the same four steps, in this order. Skipping step 2 or
3 because "the UI doesn't show that button" is the classic AI-generated
vulnerability.

```ts
// server/utils/requirePermission.ts
export async function requirePermission(event: H3Event, permission: string) {
  const session = await requireSession(event)          // 401 if absent
  if (!session.permissions.includes(permission)) {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
  }
  return session
}
```

```ts
// server/api/admin/products/index.get.ts
export default defineEventHandler(async (event) => {
  const session = await requirePermission(event, 'products:read')
  const query = await getValidatedQuery(event, productListQuerySchema.parse)

  const where = and(
    eq(products.tenantId, session.tenantId),            // scope: always
    query.status ? eq(products.status, query.status) : undefined,
    query.q ? ilike(products.name, `%${query.q}%`) : undefined,
  )
  const [data, [{ total }]] = await Promise.all([
    db.select().from(products).where(where)
      .orderBy(/* enum-mapped, see §2 */)
      .limit(query.pageSize).offset((query.page - 1) * query.pageSize),
    db.select({ total: count() }).from(products).where(where),
  ])
  return { data, total }
})
```

```ts
// server/api/admin/products/[id].put.ts
export default defineEventHandler(async (event) => {
  const session = await requirePermission(event, 'products:write')
  const id = getRouterParam(event, 'id')!
  const body = await readValidatedBody(event, productWriteSchema.parse)

  const [updated] = await db.update(products)
    .set({ ...body, updatedAt: new Date() })
    .where(and(eq(products.id, id), eq(products.tenantId, session.tenantId)))
    .returning()
  if (!updated) throw createError({ statusCode: 404, statusMessage: 'Product not found' })
  return updated
})
```

Rules:

- **Tenant/owner scoping is part of every `where`**, including update and
  delete — not just list. Fetching by bare `id` is an IDOR. Note the 404 (not
  403) for another tenant's row: don't confirm existence across tenants.
- **Validation errors are 400 with field detail** the form can map back
  (§5). `readValidatedBody` with Zod gives this shape; don't catch and
  flatten it into a generic 500.
- **Uniqueness conflicts are 409**, caught from the DB constraint and mapped
  to the field (`sku` already exists), never pre-checked with a racy
  SELECT-then-INSERT.
- No secrets or DB clients outside `server/`. Nothing sensitive in
  `runtimeConfig.public` / `NUXT_PUBLIC_*`.

## 4. Table page: URL-synced state

The URL is the state store. Read query params into typed state, write changes
back with `router.replace` (not `push` — paging shouldn't flood history),
and let the fetch react.

```vue
<!-- app/pages/admin/products/index.vue -->
<script setup lang="ts">
const route = useRoute()
const router = useRouter()

// Parse once through the shared schema — invalid params fall back to defaults
const state = computed<ProductListQuery>(() =>
  productListQuerySchema.parse(route.query))

function setQuery(patch: Partial<ProductListQuery>) {
  router.replace({ query: { ...route.query, ...patch } })
}

const { data, status, error, refresh } = await useFetch('/api/admin/products', {
  key: 'admin-products',
  query: state,               // reactive: refetches when URL state changes
  watch: [state],
})
</script>

<template>
  <div>
    <div class="flex gap-2">
      <UInput
        :model-value="state.q ?? ''"
        placeholder="Search products…"
        @update:model-value="setQuery({ q: $event || undefined, page: 1 })"
      />
      <USelectMenu
        :model-value="state.status"
        :items="['draft', 'active', 'archived']"
        placeholder="All statuses"
        @update:model-value="setQuery({ status: $event, page: 1 })"
      />
    </div>

    <UAlert v-if="error" color="error" title="Failed to load products"
      :actions="[{ label: 'Retry', onClick: () => refresh() }]" />
    <UTable v-else :data="data?.data ?? []" :columns="columns" :loading="status === 'pending'" />
    <p v-if="!error && data?.total === 0">No products match these filters.</p>

    <UPagination
      :page="state.page" :items-per-page="state.pageSize" :total="data?.total ?? 0"
      @update:page="setQuery({ page: $event })"
    />
  </div>
</template>
```

Rules:

- **Changing a filter or sort resets `page` to 1.** Staying on page 7 of a
  now-2-page result set is the most common generated-table bug.
- **Debounce search input** (~300 ms) before writing the URL; every keystroke
  is a navigation + fetch otherwise.
- **Reactive params, not snapshots.** Pass the computed/ref to `useFetch`;
  `{ query: { page: state.value.page } }` fetches once and never again.
- **Stable fetch key** (`'admin-products'`) so mutations can
  `refreshNuxtData('admin-products')` after create/delete.
- **Three states, three renders**: loading (skeleton/`loading` prop), error
  (alert + retry), empty (message that names the filters). `v-if="!data"`
  conflating all three is not acceptable.
- **Server-side pagination/sort/filter** once the resource can exceed a few
  hundred rows. Fetching everything and slicing client-side is a demo, not a
  slice. (If the dataset is genuinely tiny and bounded, say so in a comment.)
- Sorting UI writes `sort`/`dir` to the URL like everything else — do not
  keep a separate local `sorting` ref that desyncs from the link a user
  shares.

```ts
// ❌ BAD: table state in component refs — refresh resets, link shares nothing
const page = ref(1)
const q = ref('')
const { data } = await useFetch('/api/admin/products', { query: { page, q } })

// ✅ GOOD: state derived from route.query, writes go through router.replace (above)
```

## 5. Form: shared schema, dirty-check, error mapping

```vue
<!-- app/components/admin/ProductForm.vue -->
<script setup lang="ts">
const props = defineProps<{ initial: ProductWrite; submitLabel: string }>()
const emit = defineEmits<{ submit: [value: ProductWrite] }>()

const state = reactive<ProductWrite>({ ...props.initial })
const baseline = ref(JSON.stringify(props.initial))
const isDirty = computed(() => JSON.stringify(state) !== baseline.value)

// Warn on in-app navigation and tab close while dirty
onBeforeRouteLeave(() => !isDirty.value || confirm('Discard unsaved changes?'))
useEventListener(window, 'beforeunload', (e) => { if (isDirty.value) e.preventDefault() })

const form = useTemplateRef('form')
async function onSubmit() {
  emit('submit', { ...state })
}
// After a successful save the parent calls this (via template ref or a prop
// reset) so the guard doesn't fire on the post-save navigation:
defineExpose({ markClean: () => { baseline.value = JSON.stringify(state) } })
</script>

<template>
  <UForm ref="form" :schema="productWriteSchema" :state="state" @submit="onSubmit">
    <UFormField label="Name" name="name" required>
      <UInput v-model="state.name" autocomplete="off" />
    </UFormField>
    <UFormField label="SKU" name="sku" required>
      <UInput v-model="state.sku" />
    </UFormField>
    <UFormField label="Price (cents)" name="priceCents">
      <UInput v-model.number="state.priceCents" type="number" min="0" />
    </UFormField>
    <UButton type="submit" :disabled="!isDirty">{{ submitLabel }}</UButton>
  </UForm>
</template>
```

Rules:

- **`UForm` gets the same shared schema** the server uses. If the two can
  disagree, they will.
- **Server errors map back to fields.** On a 400/409 response, extract field
  errors and set them on the form (`form.value?.setErrors(...)` in Nuxt UI)
  instead of showing one generic toast. The user must see *which* field the
  server rejected — especially for uniqueness (409 on `sku`).
- **Pending state disables submit** and shows progress; double-submit creates
  duplicates. Guard in the handler too, not only via `disabled`.
- **Failed save keeps input.** Never reset the form on error.
- **Dirty-check compares against a baseline snapshot**, updated after save
  (`markClean`). Comparing against `props.initial` forever makes the guard
  fire after a successful save.
- Native semantics: real `<label>` via `UFormField`, `type`/`autocomplete`
  attributes, submit via form submit — not a clickable `<div>`.

## 6. Mutations and optimistic updates

Mutations are `$fetch` in handlers — never `useFetch` (it runs in setup/SSR
and replays). After a mutation, refresh the affected list key or patch local
data; pick one strategy per slice and be consistent.

Optimistic update is for fast, low-risk toggles (status flip, archive). The
pattern is snapshot → apply → request → rollback on failure:

```ts
async function setStatus(product: Product, status: Product['status']) {
  const previous = product.status
  product.status = status                       // optimistic
  try {
    await $fetch(`/api/admin/products/${product.id}`, {
      method: 'PUT', body: { ...product, status },
    })
  } catch {
    product.status = previous                   // rollback, visibly
    toast.add({ title: 'Could not update status', color: 'error' })
  }
}
```

Rules:

- **No optimistic update without rollback + user-visible failure.** A silent
  revert (or worse, no revert) teaches users the UI lies.
- **Deletes confirm, then refresh.** Destructive actions get a confirm modal
  naming the record; after success `refreshNuxtData('admin-products')`. If
  the deleted row was the last on page N > 1, step back a page.
- **Create navigates or refreshes — decide once.** Either return to the list
  (state preserved via URL) or stay with a success toast and `markClean`.
  Doing neither (stale list, dirty guard firing) is the generated-code
  default; don't ship it.

## 7. Permission guard (route layer)

The middleware is UX — it keeps users out of pages they can't use. It is
**not** the security boundary; §3 is.

```ts
// app/middleware/permission.ts
export default defineNuxtRouteMiddleware((to) => {
  const required = to.meta.permission as string | undefined
  if (!required) return
  const { session } = useSession()
  if (!session.value) return navigateTo('/login')
  if (!session.value.permissions.includes(required)) {
    return navigateTo('/admin')   // or an error page; never render the page
  }
})
// page: definePageMeta({ middleware: 'permission', permission: 'products:read' })
```

Rules:

- Permission keys are shared constants (`shared/permissions.ts`), typed as a
  union — a typo'd string must be a compile error, not a silent allow/deny.
- Hide/disable actions the user can't perform (don't render a Delete button
  that 403s), *and* enforce on the server. Both, always.
- Never render protected data during SSR for an unauthorized session and
  "hide it on the client" — the payload already shipped.

## 8. Tests for the slice

Minimum viable coverage per resource — schema and handler behavior, not
snapshot theatre:

```ts
// tests/product.schema.spec.ts
import { describe, expect, it } from 'vitest'
import { productListQuerySchema, productWriteSchema } from '../shared/schemas/product'

describe('productWriteSchema', () => {
  it('rejects negative price and lowercase sku', () => {
    expect(productWriteSchema.safeParse(
      { name: 'x', sku: 'abc', priceCents: -1 }).success).toBe(false)
  })
})
describe('productListQuerySchema', () => {
  it('coerces strings and applies defaults', () => {
    expect(productListQuerySchema.parse({ page: '2' }))
      .toMatchObject({ page: 2, pageSize: 20, sort: 'createdAt' })
  })
  it('rejects non-allowlisted sort keys', () => {
    expect(productListQuerySchema.safeParse({ sort: 'tenantId' }).success).toBe(false)
  })
})
```

Handler tests (with a test DB or mocked data layer) must cover:

- [ ] Unauthenticated → 401; authenticated without permission → 403
- [ ] Invalid body → 400 with field errors; duplicate unique field → 409
- [ ] Cross-tenant `id` on GET/PUT/DELETE → 404, and the row is untouched
- [ ] List respects page/pageSize/sort/filter and returns correct `total`
- [ ] Form: dirty guard blocks navigation; server 409 renders on the field

## 9. Self-review checklist

Before presenting CRUD slice code, verify none of these slipped in:

- [ ] Validation defined in two places (form vs server) instead of one shared schema
- [ ] Handler trusting client validation, or checking permission only in UI/middleware
- [ ] Query/update/delete by bare `id` without tenant/owner scope
- [ ] Free-string `sort`/filter reaching the query builder (no enum allowlist)
- [ ] Table state in local refs; refresh or shared link loses page/filters
- [ ] Filter change not resetting `page`; search not debounced
- [ ] Snapshot values (`state.value.page`) passed as reactive fetch options
- [ ] `useFetch` used for POST/PUT/DELETE; duplicate list fetches without a shared key
- [ ] Loading / error / empty conflated into one `v-if`
- [ ] Form resets on error, double-submit possible, dirty guard missing or firing after save
- [ ] Server field errors shown as a generic toast instead of mapped to fields
- [ ] Optimistic update without rollback; delete without confirm or list refresh
- [ ] Money as float; dates as `Date` objects over the wire; `any` in props/emits/handlers
- [ ] Secrets in `runtimeConfig.public`; DB code imported into `app/`

## 10. When unsure

- Check `package.json` for Nuxt / Nuxt UI / Zod versions before using
  version-gated APIs or component props.
- Prefer framework built-ins (`useFetch`, Nitro handlers, Nuxt UI form/table)
  over adding a dependency; every new dependency needs a reason the built-in
  fails.
- If a second resource is being added, copy the first slice's structure
  exactly and rename — do not invent a new pattern per resource. Divergence
  between slices is where maintenance cost compounds.
