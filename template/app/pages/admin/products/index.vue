<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { Product, ProductListQuery, ProductStatus } from '#shared/schemas/product'
import { productListQuerySchema } from '#shared/schemas/product'

definePageMeta({ middleware: 'permission', permission: 'products:read' })

const route = useRoute()
const router = useRouter()
const toast = useToast()
const { can } = useSession()
const canWrite = computed(() => can('products:write'))

/**
 * Table state lives in the URL. Refresh, back-button and shared links
 * reproduce the exact table; component-local state would be a defect.
 * Invalid params fall back to schema defaults.
 */
const state = computed<ProductListQuery>(() => {
  const parsed = productListQuerySchema.safeParse(route.query)
  return parsed.success ? parsed.data : productListQuerySchema.parse({})
})

function setQuery(patch: Record<string, string | number | undefined>) {
  const query: Record<string, string> = {}
  for (const [k, v] of Object.entries({ ...route.query, ...patch })) {
    if (v !== undefined && v !== '') query[k] = String(v)
  }
  // replace, not push — paging shouldn't flood history
  router.replace({ query })
}

// Debounced search: every keystroke must not be a navigation + fetch.
const searchInput = ref(state.value.q ?? '')
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(searchInput, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    // Changing a filter resets page to 1.
    setQuery({ q: value.trim() || undefined, page: 1 })
  }, 300)
})

const { data, status, error, refresh } = await useFetch('/api/admin/products', {
  key: 'admin-products',
  // Reactive params, not snapshots — refetches when URL state changes.
  query: computed(() => ({
    page: state.value.page,
    pageSize: state.value.pageSize,
    sort: state.value.sort,
    dir: state.value.dir,
    ...(state.value.q ? { q: state.value.q } : {}),
    ...(state.value.status ? { status: state.value.status } : {}),
  })),
})

const statusItems = [
  { label: 'All statuses', value: 'all' },
  { label: 'Draft', value: 'draft' },
  { label: 'Active', value: 'active' },
  { label: 'Archived', value: 'archived' },
]
const sortItems = [
  { label: 'Created', value: 'createdAt' },
  { label: 'Name', value: 'name' },
  { label: 'Price', value: 'priceCents' },
]

function formatPrice(cents: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
    .format(cents / 100)
}

const statusColor: Record<ProductStatus, 'neutral' | 'success' | 'warning'> = {
  draft: 'warning',
  active: 'success',
  archived: 'neutral',
}

const columns: TableColumn<Product>[] = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'sku', header: 'SKU' },
  { accessorKey: 'priceCents', header: 'Price' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'createdAt', header: 'Created' },
  { id: 'actions', header: '' },
]

/**
 * Optimistic status flip: snapshot -> apply -> request -> rollback
 * visibly on failure. No optimistic update without rollback.
 */
const busyId = ref<string | null>(null)
async function toggleStatus(product: Product) {
  const next: ProductStatus = product.status === 'active' ? 'archived' : 'active'
  const previous = product.status
  product.status = next
  busyId.value = product.id
  try {
    await $fetch(`/api/admin/products/${product.id}`, {
      method: 'PUT',
      body: {
        name: product.name,
        sku: product.sku,
        priceCents: product.priceCents,
        status: next,
      },
    })
  }
  catch {
    product.status = previous
    toast.add({ title: 'Could not update status', color: 'error' })
  }
  finally {
    busyId.value = null
  }
}

// Delete: confirm naming the record, then refresh the list key.
const deleteTarget = ref<Product | null>(null)
const deleting = ref(false)
async function confirmDelete() {
  if (!deleteTarget.value) return
  deleting.value = true
  try {
    await $fetch(`/api/admin/products/${deleteTarget.value.id}`, { method: 'DELETE' })
    toast.add({ title: `Deleted ${deleteTarget.value.name}`, color: 'success' })
    deleteTarget.value = null
    // If the deleted row was the last on page N > 1, step back a page.
    if ((data.value?.data.length ?? 0) === 1 && state.value.page > 1) {
      setQuery({ page: state.value.page - 1 })
    }
    else {
      await refreshNuxtData('admin-products')
    }
  }
  catch {
    toast.add({ title: 'Could not delete product', color: 'error' })
  }
  finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <UAlert
      v-if="route.query.denied"
      color="warning"
      title="That page needs a permission your demo role doesn't have"
      description="Switch the demo role to Admin above. The API enforces the same check server-side."
    />

    <div class="flex flex-wrap items-center gap-2">
      <UInput
        v-model="searchInput"
        placeholder="Search name or SKU…"
        icon="i-lucide-search"
        class="w-64"
      />
      <USelect
        :model-value="state.status ?? 'all'"
        :items="statusItems"
        class="w-44"
        @update:model-value="setQuery({ status: $event === 'all' ? undefined : $event, page: 1 })"
      />
      <USelect
        :model-value="state.sort"
        :items="sortItems"
        class="w-36"
        @update:model-value="setQuery({ sort: $event, page: 1 })"
      />
      <UButton
        color="neutral"
        variant="outline"
        :icon="state.dir === 'asc' ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'"
        @click="setQuery({ dir: state.dir === 'asc' ? 'desc' : 'asc', page: 1 })"
      >
        {{ state.dir === 'asc' ? 'Asc' : 'Desc' }}
      </UButton>
      <div class="ml-auto">
        <UButton v-if="canWrite" to="/admin/products/new" icon="i-lucide-plus">
          New product
        </UButton>
      </div>
    </div>

    <!-- Three states, three renders: loading / error / empty. -->
    <UAlert
      v-if="error"
      color="error"
      title="Failed to load products"
      :description="error.statusMessage || 'The API returned an error. As Guest, this is the server enforcing products:read.'"
      :actions="[{ label: 'Retry', onClick: () => refresh() }]"
    />
    <template v-else>
      <UTable
        :data="data?.data ?? []"
        :columns="columns"
        :loading="status === 'pending'"
      >
        <template #priceCents-cell="{ row }">
          {{ formatPrice(row.original.priceCents) }}
        </template>
        <template #status-cell="{ row }">
          <UBadge :color="statusColor[row.original.status]" variant="subtle">
            {{ row.original.status }}
          </UBadge>
        </template>
        <template #createdAt-cell="{ row }">
          {{ row.original.createdAt.slice(0, 10) }}
        </template>
        <template #actions-cell="{ row }">
          <div v-if="canWrite" class="flex justify-end gap-1">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              :loading="busyId === row.original.id"
              @click="toggleStatus(row.original)"
            >
              {{ row.original.status === 'active' ? 'Archive' : 'Activate' }}
            </UButton>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              :to="`/admin/products/${row.original.id}`"
            >
              Edit
            </UButton>
            <UButton
              size="xs"
              color="error"
              variant="ghost"
              @click="deleteTarget = row.original"
            >
              Delete
            </UButton>
          </div>
        </template>
      </UTable>
      <p v-if="status !== 'pending' && data?.total === 0" class="text-sm text-muted">
        No products match these filters.
      </p>
      <div class="flex items-center justify-between">
        <p class="text-sm text-muted">
          {{ data?.total ?? 0 }} products
        </p>
        <UPagination
          :page="state.page"
          :items-per-page="state.pageSize"
          :total="data?.total ?? 0"
          @update:page="setQuery({ page: $event })"
        />
      </div>
    </template>

    <UModal
      :open="!!deleteTarget"
      :title="`Delete ${deleteTarget?.name ?? ''}?`"
      description="This cannot be undone."
      @update:open="deleteTarget = null"
    >
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton color="neutral" variant="outline" @click="deleteTarget = null">
            Cancel
          </UButton>
          <UButton color="error" :loading="deleting" @click="confirmDelete">
            Delete
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
