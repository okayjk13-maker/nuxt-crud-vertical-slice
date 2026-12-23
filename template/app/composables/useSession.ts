import type { DemoRole, Permission, Session } from '#shared/permissions'
import { sessionForRole } from '#shared/permissions'

/**
 * DEMO session on the client: mirrors the `demo-role` cookie the
 * server reads. In production, load the real session from your auth
 * layer (e.g. GET /api/session). UI checks here are decoration —
 * the server enforces permissions on every handler.
 */
export function useSession() {
  const role = useCookie<DemoRole>('demo-role', { default: () => 'admin' })
  const session = computed<Session | null>(() => sessionForRole(role.value))

  function setRole(next: DemoRole) {
    role.value = next
  }

  function can(permission: Permission): boolean {
    return session.value?.permissions.includes(permission) ?? false
  }

  return { role, session, setRole, can }
}
