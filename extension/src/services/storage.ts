import {
  defaultPortalAutofillOptions,
  normalizePortalAutofillOptions,
  type PortalAutofillOptions,
} from './portalAutofill'
import {
  defaultPortalTabGroupOptions,
  normalizePortalTabGroupOptions,
  type PortalTabGroupOptions,
} from './portalTabGroup'
import { defaultToolOrder, normalizeToolOrder, type ToolButtonId } from './toolOrder'

export type CheckRecord = {
  id: string
  at: string
  tool: string
  target: string
  source: string
  status: 'ok' | 'warn' | 'error'
  result: Record<string, unknown>
}
export type Theme = 'light' | 'dark'
export type Settings = {
  timeoutMs: number
  saveHistory: boolean
  theme: Theme
  portalToolsEnabled: boolean
  ipGeolocationApiKey: string
  toolOrder: ToolButtonId[]
  portalAutofill: PortalAutofillOptions
  portalTabGroup: PortalTabGroupOptions
}
export const maxHistoryRecords = 50
export const defaultSettings: Settings = {
  timeoutMs: 3000,
  saveHistory: true,
  theme: 'light',
  portalToolsEnabled: true,
  ipGeolocationApiKey: '',
  toolOrder: defaultToolOrder,
  portalAutofill: defaultPortalAutofillOptions,
  portalTabGroup: defaultPortalTabGroupOptions,
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
}

const sensitiveField = /(?:api[-_]?key|authorization|password|passwd|secret|access[-_]?token|refresh[-_]?token|session[-_]?token)/i

export function redactSensitive(value: unknown, seen = new WeakSet<object>()): unknown {
  if (Array.isArray(value)) return value.map((item) => redactSensitive(item, seen))
  if (!value || typeof value !== 'object') return value
  if (seen.has(value)) return '[Đã lược bỏ dữ liệu lặp]'
  seen.add(value)
  const clean: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    clean[key] = sensitiveField.test(key) ? '[ĐÃ ẨN]' : redactSensitive(item, seen)
  }
  return clean
}

export async function getSettings(): Promise<Settings> {
  const data = await chrome.storage.local.get('settings')
  const saved = data.settings as Partial<Settings> | undefined
  return {
    timeoutMs: saved?.timeoutMs ?? defaultSettings.timeoutMs,
    saveHistory: saved?.saveHistory ?? defaultSettings.saveHistory,
    theme: saved?.theme === 'dark' ? 'dark' : 'light',
    portalToolsEnabled: saved?.portalToolsEnabled !== false,
    ipGeolocationApiKey: typeof saved?.ipGeolocationApiKey === 'string'
      ? saved.ipGeolocationApiKey.trim()
      : '',
    toolOrder: normalizeToolOrder(saved?.toolOrder),
    portalAutofill: normalizePortalAutofillOptions(saved?.portalAutofill),
    portalTabGroup: normalizePortalTabGroupOptions(saved?.portalTabGroup),
  }
}

export async function getHistory(): Promise<CheckRecord[]> {
  const data = await chrome.storage.local.get('history')
  const history = (data.history as CheckRecord[]) || []
  return history.map((record) => ({ ...record, result: redactSensitive(record.result) as Record<string, unknown> }))
}

export async function saveRecord(record: CheckRecord): Promise<void> {
  await saveRecords([record])
}

export async function saveRecords(records: CheckRecord[]): Promise<void> {
  if (!records.length) return
  const settings = await getSettings()
  if (!settings.saveHistory) return
  const history = await getHistory()
  const safeRecords = records.map((record) => ({
    ...record,
    result: redactSensitive(record.result) as Record<string, unknown>,
  }))
  await chrome.storage.local.set({
    history: [...safeRecords, ...history].slice(0, maxHistoryRecords),
  })
}
