import {
  loadMessageTemplates,
  messageTemplatesStorageKey,
  type MessageTemplate,
} from './messageTemplates'
import {
  normalizePasswordOptions,
  passwordOptionsKey,
  type PasswordOptions,
} from './passwordGenerator'
import { normalizePortalAutofillOptions } from './portalAutofill'
import { normalizePortalTabGroupOptions } from './portalTabGroup'
import {
  normalizePortalMonitorSettings,
  portalMonitorSettingsKey,
  type PortalMonitorSettings,
} from './portalMonitor'
import {
  isPortalVmConfig,
  portalVmConfigKey,
  type PortalVmConfig,
} from './portalVmConfig'
import { getSettings, type Settings } from './storage'
import {
  loadTagElementGroups,
  tagElementsStorageKey,
  type TagElementGroup,
  type TagElementMember,
} from './tagElements'
import { normalizeToolOrder } from './toolOrder'
import { safeTimeout } from './validation'

export const configBackupFormat = 'it-support-toolkit-config'
export const configBackupSchema = 1
const maxImportCharacters = 2_000_000
const maxTemplates = 500
const maxTagGroups = 200
const maxTagMembers = 2_000

export type ConfigBackup = {
  format: typeof configBackupFormat
  schemaVersion: number
  exportedAt: string
  extensionVersion: string
  settings: Settings
  messageTemplates: MessageTemplate[]
  tagElements: TagElementGroup[]
  portalVmConfig: PortalVmConfig | null
  portalMonitorSettings: PortalMonitorSettings | null
  passwordOptions: PasswordOptions
}

type StoredConfig = Record<string, unknown>

function objectValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function extensionVersion(): string {
  try {
    return chrome.runtime.getManifest().version
  } catch {
    return ''
  }
}

function backupSettings(value: unknown): Settings {
  const item = objectValue(value)
  if (!item) throw new Error('File cấu hình thiếu phần cài đặt chung.')
  const timeout = Number(item.timeoutMs)
  if (!Number.isFinite(timeout)) throw new Error('Thời gian chờ trong file cấu hình không hợp lệ.')
  return {
    timeoutMs: safeTimeout(timeout),
    saveHistory: item.saveHistory !== false,
    theme: item.theme === 'dark' ? 'dark' : 'light',
    portalToolsEnabled: item.portalToolsEnabled !== false,
    ipGeolocationApiKey: typeof item.ipGeolocationApiKey === 'string'
      ? item.ipGeolocationApiKey.trim().slice(0, 256)
      : '',
    toolOrder: normalizeToolOrder(item.toolOrder),
    portalAutofill: normalizePortalAutofillOptions(item.portalAutofill),
    portalTabGroup: normalizePortalTabGroupOptions(item.portalTabGroup),
  }
}

function backupTemplates(value: unknown): MessageTemplate[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new Error('Danh sách template trong file cấu hình không hợp lệ.')
  if (value.length > maxTemplates) throw new Error(`File cấu hình có quá ${maxTemplates} template.`)
  return value.map((raw, index) => {
    const item = objectValue(raw)
    if (!item) throw new Error(`Template thứ ${index + 1} trong file cấu hình không hợp lệ.`)
    const name = typeof item.name === 'string' ? item.name.trim() : ''
    const content = typeof item.content === 'string' ? item.content.trim() : ''
    if (!name || !content) throw new Error(`Template thứ ${index + 1} thiếu tên hoặc nội dung.`)
    if (name.length > 200 || content.length > 20_000) {
      throw new Error(`Template thứ ${index + 1} vượt quá giới hạn ký tự.`)
    }
    const id = typeof item.id === 'string' && item.id.trim() && item.id.length <= 100
      ? item.id.trim()
      : crypto.randomUUID()
    return { id, name, content }
  })
}

function backupTagMember(value: unknown, groupIndex: number, memberIndex: number): TagElementMember {
  const item = objectValue(value)
  if (!item) throw new Error(`Thành viên thứ ${memberIndex + 1} của lĩnh vực ${groupIndex + 1} không hợp lệ.`)
  const name = typeof item.name === 'string' ? item.name.trim() : ''
  const elementId = typeof item.elementId === 'string' ? item.elementId.trim() : ''
  if (!name) throw new Error(`Thành viên thứ ${memberIndex + 1} của lĩnh vực ${groupIndex + 1} thiếu tên.`)
  if (!/^@[^\s:[\]]+:[^\s[\]]+$/.test(elementId)) {
    throw new Error(`Element ID của "${name}" phải có dạng @id:example.com.`)
  }
  const id = typeof item.id === 'string' && item.id.trim() && item.id.length <= 100
    ? item.id.trim()
    : crypto.randomUUID()
  return { id, name: name.slice(0, 200), elementId: elementId.slice(0, 300) }
}

function backupTagGroups(value: unknown): TagElementGroup[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new Error('Danh sách Tag Element trong file cấu hình không hợp lệ.')
  if (value.length > maxTagGroups) throw new Error(`File cấu hình có quá ${maxTagGroups} lĩnh vực.`)
  return value.map((raw, groupIndex) => {
    const item = objectValue(raw)
    if (!item) throw new Error(`Lĩnh vực thứ ${groupIndex + 1} trong file cấu hình không hợp lệ.`)
    const name = typeof item.name === 'string' ? item.name.trim() : ''
    if (!name) throw new Error(`Lĩnh vực thứ ${groupIndex + 1} thiếu tên.`)
    if (!Array.isArray(item.members)) throw new Error(`Lĩnh vực "${name}" thiếu danh sách thành viên.`)
    if (item.members.length > maxTagMembers) throw new Error(`Lĩnh vực "${name}" có quá nhiều thành viên.`)
    const id = typeof item.id === 'string' && item.id.trim() && item.id.length <= 100
      ? item.id.trim()
      : crypto.randomUUID()
    return {
      id,
      name: name.slice(0, 200),
      members: item.members.map((member, memberIndex) => backupTagMember(member, groupIndex, memberIndex)),
    }
  })
}

function backupVmConfig(value: unknown): PortalVmConfig | null {
  if (value === undefined || value === null) return null
  if (!isPortalVmConfig(value)) throw new Error('Cấu hình VM Portal trong file không hợp lệ.')
  return { ...value }
}

function backupMonitorSettings(value: unknown): PortalMonitorSettings | null {
  if (value === undefined || value === null) return null
  if (!objectValue(value)) throw new Error('Cấu hình Theo dõi Portal trong file không hợp lệ.')
  return normalizePortalMonitorSettings(value)
}

export async function buildConfigBackup(): Promise<ConfigBackup> {
  const [settings, messageTemplates, tagElements, stored] = await Promise.all([
    getSettings(),
    loadMessageTemplates(),
    loadTagElementGroups(),
    chrome.storage.local.get([
      portalVmConfigKey,
      portalMonitorSettingsKey,
      passwordOptionsKey,
    ]) as Promise<StoredConfig>,
  ])
  const vmConfig = stored?.[portalVmConfigKey]
  return {
    format: configBackupFormat,
    schemaVersion: configBackupSchema,
    exportedAt: new Date().toISOString(),
    extensionVersion: extensionVersion(),
    settings,
    messageTemplates,
    tagElements,
    portalVmConfig: isPortalVmConfig(vmConfig) ? { ...vmConfig } : null,
    portalMonitorSettings: objectValue(stored?.[portalMonitorSettingsKey])
      ? normalizePortalMonitorSettings(stored[portalMonitorSettingsKey])
      : null,
    passwordOptions: normalizePasswordOptions(stored?.[passwordOptionsKey]),
  }
}

export function serializeConfigBackup(backup: ConfigBackup): string {
  return `${JSON.stringify(backup, null, 2)}\n`
}

export function parseConfigBackup(content: string): ConfigBackup {
  if (typeof content !== 'string' || !content.trim()) throw new Error('File cấu hình đang trống.')
  if (content.length > maxImportCharacters) throw new Error('File cấu hình quá lớn để import.')
  let parsed: unknown
  try {
    parsed = JSON.parse(content.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('File không phải JSON hợp lệ.')
  }
  const item = objectValue(parsed)
  if (!item) throw new Error('Nội dung file cấu hình không hợp lệ.')
  if (item.format !== configBackupFormat) {
    throw new Error('File này không phải bản sao lưu cấu hình của IT Support Toolkit.')
  }
  const schemaVersion = Number(item.schemaVersion)
  if (!Number.isInteger(schemaVersion) || schemaVersion < 1 || schemaVersion > configBackupSchema) {
    throw new Error('Phiên bản file cấu hình không được hỗ trợ.')
  }
  return {
    format: configBackupFormat,
    schemaVersion,
    exportedAt: typeof item.exportedAt === 'string' ? item.exportedAt : '',
    extensionVersion: typeof item.extensionVersion === 'string' ? item.extensionVersion : '',
    settings: backupSettings(item.settings),
    messageTemplates: backupTemplates(item.messageTemplates),
    tagElements: backupTagGroups(item.tagElements),
    portalVmConfig: backupVmConfig(item.portalVmConfig),
    portalMonitorSettings: backupMonitorSettings(item.portalMonitorSettings),
    passwordOptions: normalizePasswordOptions(item.passwordOptions),
  }
}

export function describeConfigBackup(backup: ConfigBackup): string {
  const members = backup.tagElements.reduce((total, group) => total + group.members.length, 0)
  return [
    `- Cài đặt chung: thời gian chờ ${backup.settings.timeoutMs} ms · API key IPGeolocation ${backup.settings.ipGeolocationApiKey ? 'đã có' : 'chưa có'}`,
    `- Thứ tự nút công cụ: ${backup.settings.toolOrder.length} nút`,
    `- Template tin nhắn: ${backup.messageTemplates.length}`,
    `- Tag Element: ${backup.tagElements.length} lĩnh vực · ${members} thành viên`,
    `- Cấu hình VM Portal: ${backup.portalVmConfig ? 'có' : 'không'}`,
    `- Theo dõi Portal: ${backup.portalMonitorSettings
      ? backup.portalMonitorSettings.enabled ? 'đang bật' : 'đang tắt'
      : 'không'}`,
    `- Tùy chọn tạo mật khẩu: ${backup.passwordOptions.length} ký tự`,
  ].join('\n')
}

export function downloadConfigBackup(backup: ConfigBackup): void {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([serializeConfigBackup(backup)], {
    type: 'application/json;charset=utf-8',
  }))
  link.download = `it-support-toolkit-config-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export async function applyConfigBackup(backup: ConfigBackup): Promise<void> {
  await chrome.storage.local.set({
    settings: backup.settings,
    [messageTemplatesStorageKey]: backup.messageTemplates,
    [tagElementsStorageKey]: backup.tagElements,
    [passwordOptionsKey]: backup.passwordOptions,
    ...(backup.portalVmConfig ? { [portalVmConfigKey]: backup.portalVmConfig } : {}),
  })
  if (!backup.portalVmConfig) {
    await chrome.storage.local.remove(portalVmConfigKey)
  }
  if (backup.portalMonitorSettings && chrome.runtime?.sendMessage) {
    const response = await chrome.runtime.sendMessage({
      type: 'toolkit:apply-monitor-config',
      settings: backup.portalMonitorSettings,
    }) as { error?: string } | undefined
    if (response?.error) throw new Error(`Không thể áp dụng cấu hình Theo dõi Portal: ${response.error}`)
  }
}
