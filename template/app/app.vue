<script setup lang="ts">
import type { DemoRole } from '#shared/permissions'

const { role, setRole } = useSession()

const roleItems: { label: string, value: DemoRole }[] = [
  { label: 'Admin (read + write)', value: 'admin' },
  { label: 'Viewer (read only)', value: 'viewer' },
  { label: 'Guest (no access)', value: 'guest' },
]

async function onRoleChange(value: DemoRole) {
  setRole(value)
  await refreshNuxtData()
}
</script>

<template>
  <UApp>
    <UContainer class="py-8">
      <header class="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <NuxtLink to="/admin/products" class="text-xl font-semibold">
            Nuxt CRUD Vertical Slice
          </NuxtLink>
          <p class="text-sm text-muted">
            One resource, end to end: shared schema → Nitro API → URL-synced table → dirty-checked form.
          </p>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-sm text-muted">Demo role</span>
          <USelect
            :model-value="role"
            :items="roleItems"
            class="w-52"
            @update:model-value="onRoleChange"
          />
        </div>
      </header>
      <NuxtPage />
    </UContainer>
  </UApp>
</template>
