import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  defaultPortalTabGroupOptions,
  normalizePortalTabGroupOptions,
  portalTabGroupTitle,
  syncPortalTabGroup,
} from './portalTabGroup'
import type { PortalMonitorSettings } from './portalMonitor'

const settings: PortalMonitorSettings = {
  enabled: true,
  ticketEnabled: true,
  computingErrorEnabled: true,
  ticketNotificationsEnabled: true,
  computingErrorNotificationsEnabled: true,
  ticketTabId: 7,
  computingErrorTabId: 22,
  intervalSeconds: 100,
}

function stubChrome(options: {
  tabs?: Array<{ id: number; windowId?: number; pinned?: boolean }>
  groups?: Array<{ id: number; windowId: number; title: string }>
  groupTabs?: number[]
} = {}) {
  const tabs = options.tabs ?? [
    { id: 7, windowId: 1, pinned: false },
    { id: 22, windowId: 1, pinned: false },
  ]
  const groups = options.groups ?? []
  const group = vi.fn(async (options?: { groupId?: number }) => options?.groupId ?? 100)
  const ungroup = vi.fn(async () => {})
  const update = vi.fn(async () => {})
  const queryGroups = vi.fn(async () => groups)
  const queryTabs = vi.fn(async () => (options.groupTabs ?? []).map(id => ({ id })))
  vi.stubGlobal('chrome', {
    tabs: {
      get: vi.fn(async (id: number) => {
        const tab = tabs.find(item => item.id === id)
        if (!tab) throw new Error('missing tab')
        return { id, windowId: tab.windowId ?? 1, pinned: tab.pinned === true }
      }),
      group,
      ungroup,
      query: queryTabs,
    },
    tabGroups: { query: queryGroups, update },
  })
  return { group, ungroup, update, queryGroups, queryTabs }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Portal tab group', () => {
  it('keeps grouping enabled without collapsing by default', () => {
    expect(defaultPortalTabGroupOptions).toEqual({ enabled: true, collapsed: false })
    expect(normalizePortalTabGroupOptions(undefined)).toEqual(defaultPortalTabGroupOptions)
    expect(normalizePortalTabGroupOptions({ enabled: false, collapsed: true }))
      .toEqual({ enabled: false, collapsed: true })
    expect(normalizePortalTabGroupOptions({ enabled: 'yes', collapsed: 1 }))
      .toEqual(defaultPortalTabGroupOptions)
  })

  it('creates a blue Portal Long Vân group for monitored tabs in one window', async () => {
    const mock = stubChrome()
    await syncPortalTabGroup(settings, { enabled: true, collapsed: false })
    expect(mock.group).toHaveBeenCalledWith({ tabIds: [7, 22], createProperties: { windowId: 1 } })
    expect(mock.update).toHaveBeenCalledWith(100, {
      title: portalTabGroupTitle,
      color: 'blue',
      collapsed: false,
    })
  })

  it('reuses the existing group, removes stale tabs and applies the collapsed setting', async () => {
    const mock = stubChrome({
      tabs: [{ id: 7, windowId: 1 }],
      groups: [{ id: 55, windowId: 1, title: portalTabGroupTitle }],
      groupTabs: [7, 99],
    })
    await syncPortalTabGroup({ ...settings, computingErrorTabId: undefined }, {
      enabled: true,
      collapsed: true,
    })
    expect(mock.ungroup).toHaveBeenCalledWith([99])
    expect(mock.group).toHaveBeenCalledWith({ tabIds: [7], groupId: 55 })
    expect(mock.update).toHaveBeenCalledWith(55, expect.objectContaining({ collapsed: true }))
  })

  it('skips browser-pinned tabs because they cannot belong to a group', async () => {
    const mock = stubChrome({
      tabs: [{ id: 7, windowId: 1, pinned: true }, { id: 22, windowId: 1, pinned: false }],
    })
    await syncPortalTabGroup(settings, { enabled: true, collapsed: false })
    expect(mock.group).toHaveBeenCalledWith({ tabIds: [22], createProperties: { windowId: 1 } })
  })

  it('ungroups every tab when grouping is disabled', async () => {
    const mock = stubChrome({
      groups: [{ id: 55, windowId: 1, title: portalTabGroupTitle }],
      groupTabs: [7, 22],
    })
    await syncPortalTabGroup(settings, { enabled: false, collapsed: false })
    expect(mock.ungroup).toHaveBeenCalledWith([7, 22])
    expect(mock.group).not.toHaveBeenCalled()
  })

  it('creates one group per window when monitored tabs are split', async () => {
    const mock = stubChrome({
      tabs: [{ id: 7, windowId: 1 }, { id: 22, windowId: 2 }],
    })
    await syncPortalTabGroup(settings, { enabled: true, collapsed: false })
    expect(mock.group).toHaveBeenCalledWith({ tabIds: [7], createProperties: { windowId: 1 } })
    expect(mock.group).toHaveBeenCalledWith({ tabIds: [22], createProperties: { windowId: 2 } })
  })
})
