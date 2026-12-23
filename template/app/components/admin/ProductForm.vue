<script setup lang="ts">
import type { FormError } from '@nuxt/ui'
import type { ProductWrite } from '#shared/schemas/product'
import { productWriteSchema } from '#shared/schemas/product'

const props = defineProps<{
  initial: ProductWrite
  submitLabel: string
  pending?: boolean
}>()

const emit = defineEmits<{ submit: [value: ProductWrite] }>()

const state = reactive<ProductWrite>({ ...props.initial })

// Dirty-check compares against a baseline snapshot, updated after save
// via markClean() — comparing against props.initial forever would make
// the guard fire after a successful save.
const baseline = ref(JSON.stringify(props.initial))
const isDirty = computed(() => JSON.stringify(state) !== baseline.value)

// No silent data loss: warn on in-app navigation and tab close.
onBeforeRouteLeave(() => !isDirty.value || confirm('Discard unsaved changes?'))
onMounted(() => {
  const handler = (e: BeforeUnloadEvent) => {
    if (isDirty.value) e.preventDefault()
  }
  window.addEventListener('beforeunload', handler)
  onBeforeUnmount(() => window.removeEventListener('beforeunload', handler))
})

const form = useTemplateRef('form')
const serverErrors = ref<FormError[]>([])

function onSubmit() {
  if (props.pending) return // double-submit guard, not only via `disabled`
  serverErrors.value = []
  emit('submit', { ...state })
}

/** Parent calls this with the API's fieldErrors (400/409) so the
 *  error renders next to the field the server rejected. */
function setServerErrors(fieldErrors: Record<string, string>) {
  serverErrors.value = Object.entries(fieldErrors).map(([name, message]) => ({
    name,
    message,
  }))
  form.value?.setErrors(serverErrors.value)
}

defineExpose({
  markClean: () => {
    baseline.value = JSON.stringify(state)
  },
  setServerErrors,
  isDirty,
})

const statusItems = ['draft', 'active', 'archived']
</script>

<template>
  <UForm
    ref="form"
    :schema="productWriteSchema"
    :state="state"
    class="max-w-lg space-y-4"
    @submit="onSubmit"
  >
    <UFormField label="Name" name="name" required>
      <UInput v-model="state.name" autocomplete="off" class="w-full" />
    </UFormField>
    <UFormField label="SKU" name="sku" required hint="Uppercase letters, digits, dashes">
      <UInput v-model="state.sku" autocomplete="off" class="w-full" />
    </UFormField>
    <UFormField label="Price (cents)" name="priceCents" hint="Integer minor units, never floats">
      <UInput v-model.number="state.priceCents" type="number" min="0" class="w-full" />
    </UFormField>
    <UFormField label="Status" name="status">
      <USelect v-model="state.status" :items="statusItems" class="w-full" />
    </UFormField>
    <div class="flex items-center gap-3">
      <UButton type="submit" :loading="pending" :disabled="!isDirty || pending">
        {{ submitLabel }}
      </UButton>
      <span v-if="isDirty" class="text-sm text-muted">Unsaved changes</span>
    </div>
  </UForm>
</template>
