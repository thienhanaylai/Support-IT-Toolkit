import type { PortalMonitorSettings } from './portalMonitor'

export type PortalTabGroupOptions = {
  enabled: boolean
  collapsed: boolean
}

export const portalTabGroupTitle = 'Portal Long Vân'

export const defaultPortalTabGroupOptions: PortalTabGroupOptions = {
  enabled: true,
  collapsed: false,
}

export function normalizePortalTabGroupOptions(value: unknown): PortalTabGroupOptions {
  const saved = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<PortalTabGroupOptions>
    : {}
  return {
    enabled: saved.enabled !== false,
    collapsed: saved.collapsed === true,
  }
}

type MonitoredTab = {
  id: number
  windowId: number
  pinned: boolean
}

function monitoredTabIds(settings: PortalMonitorSettings): number[] {
  if (!settings.enabled) return []
  return [
    ...(settings.ticketEnabled && settings.ticketTabId !== undefined ? [settings.ticketTabId] : []),
    ...(settings.computingErrorEnabled && settings.computingErrorTabId !== undefined
      ? [settings.computingErrorTabId]
      : []),
  ]
}

async function loadMonitoredTabs(ids: number[]): Promise<MonitoredTab[]> {
  const tabs = await Promise.all(ids.map((id) => chrome.tabs.get(id).catch(() => null)))
  return tabs.flatMap((tab) => tab?.id === undefined
    ? []
    : [{ id: tab.id, windowId: tab.windowId, pinned: tab.pinned === true }])
}

async function portalGroups(): Promise<chrome.tabGroups.TabGroup[]> {
  const groups = await chrome.tabGroups.query({})
  return groups.filter((group) => group.title === portalTabGroupTitle)
}

async function removeUnexpectedGroupTabs(keep: Set<number>): Promise<void> {
  const groups = await portalGroups()
  for (const group of groups) {
    const tabs = await chrome.tabs.query({ groupId: group.id }).catch(() => [])
    const remove = tabs
      .map((tab) => tab.id)
      .filter((id): id is number => id !== undefined && !keep.has(id))
    if (remove.length) {
      await chrome.tabs.ungroup(remove as [number, ...number[]]).catch(() => {})
    }
  }
}

/**
 * Keeps one "Portal Long Vân" group per browser window with only the currently
 * monitored Ticket/Computing tabs. Pinned tabs cannot belong to a tab group and
 * are skipped. The function is a no-op on browsers without tabGroups support.
 */
export async function syncPortalTabGroup(
  settings: PortalMonitorSettings,
  options: PortalTabGroupOptions,
): Promise<void> {
  if (!chrome.tabs?.group || !chrome.tabs?.ungroup || !chrome.tabGroups?.query ||
      !chrome.tabGroups?.update) return
  const desired = options.enabled ? await loadMonitoredTabs(monitoredTabIds(settings)) : []
  const groupable = desired.filter((tab) => !tab.pinned)
  const keep = new Set(groupable.map((tab) => tab.id))
  await removeUnexpectedGroupTabs(keep)
  if (!groupable.length) return

  const groups = await portalGroups()
  const byWindow = new Map<number, [number, ...number[]]>()
  for (const tab of groupable) {
    const ids = byWindow.get(tab.windowId)
    if (ids) ids.push(tab.id)
    else byWindow.set(tab.windowId, [tab.id])
  }
  for (const [windowId, tabIds] of byWindow) {
    const existing = groups.find((group) => group.windowId === windowId)
    try {
      const grouped = existing
        ? chrome.tabs.group({ tabIds, groupId: existing.id })
        : chrome.tabs.group({ tabIds, createProperties: { windowId } })
      const groupId = await grouped as number
      await chrome.tabGroups.update(groupId, {
        title: portalTabGroupTitle,
        color: 'blue',
        collapsed: options.collapsed,
      })
    } catch {
      // A tab can be closing, pinned or dragged while the group is being updated.
    }
  }
}
