import type { Permission } from '#shared/permissions'

/**
 * Route guard = UX layer only. It keeps users out of pages they
 * can't use; it is NOT the security boundary (the Nitro handlers are).
 * Usage: definePageMeta({ middleware: 'permission', permission: 'products:read' })
 */
export default defineNuxtRouteMiddleware((to) => {
  const required = to.meta.permission as Permission | undefined
  if (!required) return
  // The list page itself renders the "denied" alert + API error state;
  // redirecting to it again would loop.
  if (to.path === '/admin/products' && to.query.denied) return
  const { session, can } = useSession()
  if (!session.value || !can(required)) {
    return navigateTo('/admin/products?denied=1')
  }
})
