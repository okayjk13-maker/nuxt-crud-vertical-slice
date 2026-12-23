<script setup lang="ts">
import type { Product, ProductWrite } from '#shared/schemas/product'

definePageMeta({ middleware: 'permission', permission: 'products:write' })

const route = useRoute()
const toast = useToast()
const form = useTemplateRef('form')
const pending = ref(false)
const id = route.params.id as string

const { data: product, error } = await useFetch<Product>(
  `/api/admin/products/${id}`,
  { key: `admin-product-${id}` },
)

const initial = computed<ProductWrite | null>(() =>
  product.value
    ? {
        name: product.value.name,
        sku: product.value.sku,
        priceCents: product.value.priceCents,
        status: product.value.status,
      }
    : null,
)

async function onSubmit(value: ProductWrite) {
  pending.value = true
  try {
    await $fetch(`/api/admin/products/${id}`, { method: 'PUT', body: value })
    form.value?.markClean()
    toast.add({ title: 'Product saved', color: 'success' })
    await navigateTo('/admin/products')
  }
  catch (err) {
    const fieldErrors = (err as { data?: { fieldErrors?: Record<string, string> } })
      .data?.fieldErrors
    if (fieldErrors) form.value?.setServerErrors(fieldErrors)
    else toast.add({ title: 'Could not save product', color: 'error' })
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <h1 class="text-lg font-semibold">
      Edit product
    </h1>
    <UAlert
      v-if="error"
      color="error"
      title="Product not found"
      description="It may belong to another tenant — the API returns 404 either way."
    />
    <AdminProductForm
      v-else-if="initial"
      ref="form"
      :initial="initial"
      submit-label="Save changes"
      :pending="pending"
      @submit="onSubmit"
    />
  </div>
</template>
