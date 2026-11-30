import { checkHostModes, type CheckHostMode } from './network/check-host'

export const toolButtonIds = [...checkHostModes, 'whois'] as const
export type ToolButtonId = CheckHostMode | 'whois'

export const toolButtonLabels: Record<ToolButtonId, string> = {
  ping: 'Ping',
  http: 'HTTP',
  tcp: 'TCP',
  udp: 'UDP',
  dns: 'Record',
  ip_info: 'IP Info',
  whois: 'Whois',
}

export const defaultToolOrder: ToolButtonId[] = [...toolButtonIds]

export function isToolButtonId(value: unknown): value is ToolButtonId {
  return typeof value === 'string' && (toolButtonIds as readonly string[]).includes(value)
}

/**
 * Keeps saved orders safe: unknown or duplicate ids are dropped, and any new
 * button added in a later version is appended so it never disappears.
 */
export function normalizeToolOrder(value: unknown): ToolButtonId[] {
  const result: ToolButtonId[] = []
  if (Array.isArray(value)) {
    for (const item of value) {
      if (isToolButtonId(item) && !result.includes(item)) result.push(item)
    }
  }
  for (const id of defaultToolOrder) {
    if (!result.includes(id)) result.push(id)
  }
  return result
}
