# Nuxt CRUD Vertical Slice — template

Runnable companion to the `nuxt-crud-vertical-slice` agent skill: a complete `products` resource in Nuxt 4 + Nuxt UI, implementing every rule in the skill.

## Run it

```bash
npm install
npm run dev     # http://localhost:3000 → /admin/products
npm test        # vitest: schema + handler logic
npm run build   # production build
```

Zero setup: in-memory data layer, demo role switcher (Admin / Viewer / Guest) in the header. Viewer is read-only, Guest gets 401 from the API — switch roles to see server-side enforcement, not just hidden buttons.

## Layout

```
shared/
  schemas/product.ts     # one Zod schema: entity + write payload + list query
  permissions.ts         # permission keys (typed union) + demo sessions
app/
  pages/admin/products/  # index (URL-synced table), new, [id] (edit)
  components/admin/ProductForm.vue   # dirty-check, server-error mapping
  composables/useSession.ts
  middleware/permission.ts           # route guard (UX layer only)
server/
  api/admin/products/    # index.get/post, [id].get/put/delete
  utils/productService.ts  # authorize → tenant-scope → act (unit-tested)
  utils/store.ts           # in-memory data layer — swap for your ORM
  utils/session.ts         # demo session — swap for your real auth
  utils/validate.ts        # shared-schema validation, 400 + fieldErrors
tests/
  product.schema.spec.ts
  product.api.spec.ts    # 401/403, cross-tenant 404, 409, list behavior
```

## Adapt it

1. Rename `products` → your resource (keep the structure identical per resource).
2. Replace `server/utils/store.ts` with your ORM; keep every query tenant-scoped in the service layer.
3. Replace `server/utils/session.ts` with real auth returning `{ userId, tenantId, permissions }`.
4. Add a second resource by copying the slice and renaming — do not invent a new pattern per resource.

Pinned: Nuxt 4.7.1, Nuxt UI 4.13.3, Vue 3.5.48, Zod 4.6.7, Vitest 5.1.2. Node >= 20.
