import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  applyConfigBackup,
  buildConfigBackup,
  configBackupFormat,
  describeConfigBackup,
  parseConfigBackup,
  serializeConfigBackup,
} from './configBackup'
import { messageTemplatesStorageKey } from './messageTemplates'
import { passwordOptionsKey } from './passwordGenerator'
import { portalMonitorSettingsKey } from './portalMonitor'
import { portalVmConfigKey } from './portalVmConfig'
import { tagElementsStorageKey } from './tagElements'

const stored: Record<string, unknown> = {
  settings: {
    timeoutMs: 2500,
    saveHistory: false,
    theme: 'dark',
    portalToolsEnabled: false,
    ipGeolocationApiKey: ' secret-key ',
    toolOrder: ['whois', 'ping', 'http', 'tcp', 'udp', 'dns', 'ip_info'],
  },
  messageTemplates: [{ id: 't1', name: 'Bàn giao', content: 'Nội dung bàn giao' }],
  tagElements: [{
    id: 'g1',
    name: 'Vmware',
    members: [{ id: 'm1', name: 'An', elementId: '@an:example.com' }],
  }],
  [portalVmConfigKey]: {
    cpu: 2, ramGB: 4, internetMbps: 200, diskGB: 50, diskType: 'NVME_STORAGE',
    os: 'Ubuntu 24.04', osId: 'os-1', siteProvider: 'Site A', siteProviderId: 'site-1',
    serviceType: 'VM', serviceTypeId: 'service-1', ownerName: 'An', serviceCode: 'SVC',
  },
  [portalMonitorSettingsKey]: {
    enabled: true,
    ticketEnabled: true,
    computingErrorEnabled: false,
    ticketTabId: 7,
    intervalSeconds: 60,
  },
  [passwordOptionsKey]: {
    length: 24, specialCount: 2, numbers: true, lowercase: true,
    uppercase: true, special: true, excludeEnabled: true, excludeChars: 'O0',
  },
}

function stubChrome(sendMessage = vi.fn(async () => ({}))) {
  const set = vi.fn(async (values: Record<string, unknown>) => {
    Object.assign(stored, values)
  })
  const remove = vi.fn(async (key: string) => {
    delete stored[key]
  })
  const get = vi.fn(async (keys: string | string[]) => {
    const requested = Array.isArray(keys) ? keys : [keys]
    return Object.fromEntries(requested.filter(key => key in stored).map(key => [key, stored[key]]))
  })
  vi.stubGlobal('chrome', {
    runtime: {
      getManifest: () => ({ version: '0.2.2.7' }),
      sendMessage,
    },
    storage: { local: { get, set, remove } },
  })
  return { get, set, remove, sendMessage }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('configuration backup', () => {
  it('exports every configurable section and keeps runtime data out', async () => {
    const { get } = stubChrome()
    const backup = await buildConfigBackup()
    expect(backup).toMatchObject({
      format: configBackupFormat,
      schemaVersion: 1,
      extensionVersion: '0.2.2.7',
      settings: {
        timeoutMs: 2500,
        ipGeolocationApiKey: 'secret-key',
        theme: 'dark',
        portalAutofill: {
          template: false, vmName: true, resources: true, disk: true, deployment: true, cloneFull: true,
        },
        portalTabGroup: { enabled: true, collapsed: false },
      },
    })
    expect(backup.messageTemplates).toEqual([{ id: 't1', name: 'Bàn giao', content: 'Nội dung bàn giao' }])
    expect(backup.tagElements[0].members[0].elementId).toBe('@an:example.com')
    expect(backup.portalVmConfig).toMatchObject({ cpu: 2, serviceCode: 'SVC' })
    expect(backup.portalMonitorSettings).toMatchObject({ enabled: true, intervalSeconds: 60 })
    expect(backup.passwordOptions).toMatchObject({ length: 24, excludeChars: 'O0' })
    expect(get).toHaveBeenCalledWith([portalVmConfigKey, portalMonitorSettingsKey, passwordOptionsKey])
    expect(backup).not.toHaveProperty('history')
    expect(backup).not.toHaveProperty('authenticatorVault')
    expect(backup).not.toHaveProperty('passwordGeneratorRecent')
  })

  it('round-trips through JSON and describes the contents', async () => {
    stubChrome()
    const backup = await buildConfigBackup()
    const parsed = parseConfigBackup(serializeConfigBackup(backup))
    expect(parsed).toEqual(backup)
    const summary = describeConfigBackup(parsed)
    expect(summary).toContain('API key IPGeolocation đã có')
    expect(summary).toContain('Template tin nhắn: 1')
    expect(summary).toContain('Tag Element: 1 lĩnh vực · 1 thành viên')
    expect(summary).toContain('Cấu hình VM Portal: có')
  })

  it('rejects foreign, unsupported and malformed files', () => {
    expect(() => parseConfigBackup('')).toThrow('trống')
    expect(() => parseConfigBackup('{bad json')).toThrow('JSON hợp lệ')
    expect(() => parseConfigBackup('{"format":"other"}')).toThrow('không phải bản sao lưu')
    expect(() => parseConfigBackup(JSON.stringify({
      format: configBackupFormat, schemaVersion: 99, settings: {},
    }))).toThrow('không được hỗ trợ')
    expect(() => parseConfigBackup(JSON.stringify({
      format: configBackupFormat, schemaVersion: 1, settings: {},
    }))).toThrow('Thời gian chờ')
    expect(() => parseConfigBackup(JSON.stringify({
      format: configBackupFormat,
      schemaVersion: 1,
      settings: { timeoutMs: 3000 },
      messageTemplates: [{ id: 'x', name: '', content: 'a' }],
    }))).toThrow('thiếu tên hoặc nội dung')
    expect(() => parseConfigBackup(JSON.stringify({
      format: configBackupFormat,
      schemaVersion: 1,
      settings: { timeoutMs: 3000 },
      tagElements: [{ id: 'g', name: 'X', members: [{ id: 'm', name: 'A', elementId: 'not-an-id' }] }],
    }))).toThrow('@id:example.com')
  })

  it('applies the configuration atomically and syncs Portal monitoring', async () => {
    const { set, remove, sendMessage } = stubChrome()
    const backup = parseConfigBackup(serializeConfigBackup(await buildConfigBackup()))
    set.mockClear()
    remove.mockClear()
    await applyConfigBackup({
      ...backup,
      portalVmConfig: null,
      settings: { ...backup.settings, ipGeolocationApiKey: 'new-key' },
    })
    expect(set).toHaveBeenCalledWith(expect.objectContaining({
      settings: expect.objectContaining({ ipGeolocationApiKey: 'new-key' }),
      [messageTemplatesStorageKey]: backup.messageTemplates,
      [tagElementsStorageKey]: backup.tagElements,
      [passwordOptionsKey]: backup.passwordOptions,
    }))
    expect(set.mock.calls[0][0]).not.toHaveProperty(portalVmConfigKey)
    expect(remove).toHaveBeenCalledWith(portalVmConfigKey)
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'toolkit:apply-monitor-config',
      settings: backup.portalMonitorSettings,
    })
  })

  it('surfaces background errors when Portal monitoring cannot be restored', async () => {
    const sendMessage = vi.fn(async () => ({ error: 'tab không hợp lệ' }))
    stubChrome(sendMessage)
    const backup = parseConfigBackup(serializeConfigBackup(await buildConfigBackup()))
    await expect(applyConfigBackup(backup)).rejects.toThrow('tab không hợp lệ')
  })
})
