/**
 * Permission keys are shared constants typed as a union —
 * a typo'd string is a compile error, not a silent allow/deny.
 */
export const PERMISSIONS = ['products:read', 'products:write'] as const
export type Permission = (typeof PERMISSIONS)[number]

export type DemoRole = 'admin' | 'viewer' | 'guest'

/**
 * Demo session shape. In production this comes from your auth layer
 * (session cookie -> user -> tenant + permissions); the slice only
 * depends on this shape, not on how you produce it.
 */
export interface Session {
  userId: string
  tenantId: string
  permissions: Permission[]
}

export const DEMO_TENANT_ID = 'demo-tenant'

export function sessionForRole(role: DemoRole): Session | null {
  switch (role) {
    case 'admin':
      return {
        userId: 'demo-admin',
        tenantId: DEMO_TENANT_ID,
        permissions: ['products:read', 'products:write'],
      }
    case 'viewer':
      return {
        userId: 'demo-viewer',
        tenantId: DEMO_TENANT_ID,
        permissions: ['products:read'],
      }
    case 'guest':
      return null
  }
}
