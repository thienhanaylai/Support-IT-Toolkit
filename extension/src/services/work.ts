import type { Tool } from './checks'
import type { CheckRecord } from './storage'
import type { HTTPMethod } from './network/http-ping'
import type { DoHRecordType, DoHResolver } from './network/dns-lookup'
import type { CheckHostMode, CheckHostRecordType, CheckHostRegion } from './network/check-host'
import type { CheckProgress } from './progress'

export const jobKey = 'currentCheck'
export const draftKey = 'popupDraft'

/**
 * Bumped whenever the popup relies on new background behaviour (for example the
 * IP Info mode). A background worker from an older build omits this field, so
 * the popup can tell the user to reload the extension instead of silently
 * running the wrong check.
 */
export const checkHostProtocol = 5

export type CheckRequest = {
  tool: Tool
  input: string
  httpCount: number
  httpMethod?: HTTPMethod
  dohRecordType?: DoHRecordType
  dohResolver?: DoHResolver
  checkHostMode?: CheckHostMode
  checkHostRecordType?: CheckHostRecordType
  checkHostNodes?: number
  checkHostRegion?: CheckHostRegion
  tabId?: number
}

export type CheckJob = {
  id: string
  tool: Tool
  protocol?: number
  status: 'running' | 'done' | 'error' | 'interrupted' | 'cancelled'
  progress: CheckProgress[]
  record?: CheckRecord
  error?: string
}

export type PopupDraft = {
  input: string
  whoisInput?: string
  httpCount: number
  httpMethod?: HTTPMethod
  dohRecordType?: DoHRecordType
  dohResolver?: DoHResolver
  checkHostMode?: CheckHostMode
  checkHostRecordType?: CheckHostRecordType
  checkHostNodes?: number
  checkHostNodeLimit?: number
  checkHostPort?: number
  checkHostRegion?: CheckHostRegion
  tool: Tool | null
}
