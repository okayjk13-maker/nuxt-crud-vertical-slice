import type { H3Event } from 'h3'
import { getCookie } from 'h3'
import type { DemoRole, Session } from '#shared/permissions'
import { sessionForRole } from '#shared/permissions'

export const DEMO_ROLE_COOKIE = 'demo-role'

/**
 * DEMO session resolution: reads the `demo-role` cookie set by the
 * role switcher in the UI (admin / viewer / guest).
 *
 * In production, replace this with your real auth: verify the session
 * cookie/token server-side and load the user's tenant + permissions.
 * The slice only depends on the returned `Session | null` shape.
 * Never trust a client-supplied role like this outside a demo.
 */
export function getDemoSession(event: H3Event): Session | null {
  const role = (getCookie(event, DEMO_ROLE_COOKIE) ?? 'admin') as DemoRole
  return sessionForRole(role)
}
