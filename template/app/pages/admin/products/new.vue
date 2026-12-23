<script setup lang="ts">
import type { ProductWrite } from '#shared/schemas/product'

definePageMeta({ middleware: 'permission', permission: 'products:write' })

const toast = useToast()
const form = useTemplateRef('form')
const pending = ref(false)

const initial: ProductWrite = { name: '', sku: '', priceCents: 0, status: 'draft' }

async function onSubmit(value: ProductWrite) {
  pending.value = true
  try {
    await $fetch('/api/admin/products', { method: 'POST', body: value })
    form.value?.markClean()
    toast.add({ title: 'Product created', color: 'success' })
    await navigateTo('/admin/products')
  }
  catch (err) {
    // Server field errors (400/409) map back to fields; input is kept.
    const fieldErrors = (err as { data?: { fieldErrors?: Record<string, string> } })
      .data?.fieldErrors
    if (fieldErrors) form.value?.setServerErrors(fieldErrors)
    else toast.add({ title: 'Could not create product', color: 'error' })
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <h1 class="text-lg font-semibold">
      New product
    </h1>
    <AdminProductForm
      ref="form"
      :initial="initial"
      submit-label="Create product"
      :pending="pending"
      @submit="onSubmit"
    />
  </div>
</template>
