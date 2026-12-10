import type { CheckProgress } from '../progress'
import { abortError, withTimeout } from './timeout'

// Encoded build endpoint so the address is not written plainly in the source.
const whoisEndpointCipher = 'aHR0cHM6Ly9hcGktZ2F0ZXdheS5sb25ndmFuLnZuL2Nsb3VkLXNlcnZpY2UtYXBpL2dyYXBocWw='

export function whoisApiEndpoint(): string {
  try {
    return atob(whoisEndpointCipher).trim()
  } catch {
    return ''
  }
}

export const whoisDomainInfoMutation = `mutation GetDomainInfo($domainName: String!) {
    getDomainInfo(domainName: $domainName, isClearCache: null) {
        dnssec
        domainName
        existed
        expiredDate
        idnDomainName
        issuedDate
        dns
        reason
        registrantName
        registrarEnUrl
        registrarViUrl
        renewalDeadline
        status
        registrarName
        __typename
    }
}`

type JsonRecord = Record<string, unknown>

function record(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {}
}

function textValue(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number') return String(value)
  return ''
}

/** Domain dates are date-only values; show them as DD/MM/YYYY without time. */
export function formatWhoisDate(value: unknown): string {
  const raw = textValue(value)
  if (!raw) return ''
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`
  if (/^-?\d{10,13}$/.test(raw)) {
    const timestamp = Number(raw)
    const date = new Date(Math.abs(timestamp) < 1_000_000_000_000 ? timestamp * 1000 : timestamp)
    if (!Number.isNaN(date.getTime())) {
      const day = String(date.getUTCDate()).padStart(2, '0')
      const month = String(date.getUTCMonth() + 1).padStart(2, '0')
      return `${day}/${month}/${date.getUTCFullYear()}`
    }
  }
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? raw : date.toLocaleDateString('vi-VN')
}

function boolValue(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    if (['signed', 'secure', 'true', 'yes'].includes(normalized)) return true
    if (['unsigned', 'insecure', 'false', 'no'].includes(normalized)) return false
  }
  return null
}

function statusValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
      .map((item) => item.trim())
      .join(', ')
  }
  return textValue(value)
}

function stringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      if (typeof item === 'string') return item.trim() ? [item.trim()] : []
      return []
    })
  }
  if (typeof value === 'string') {
    return value.split(/\r?\n|,|;/).map((item) => item.trim()).filter(Boolean)
  }
  return []
}

export function parseWhoisDomain(input: string): string {
  let value = input.trim()
  if (!value) throw new Error('Hãy nhập tên miền cần tra cứu')
  if (/^https?:\/\//i.test(value)) {
    try {
      value = new URL(value).hostname
    } catch {
      throw new Error('Tên miền không hợp lệ')
    }
  } else {
    value = value.split(/[/?#\s]/)[0]
  }
  value = value.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase()
  if (value.includes(':') || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(value)) {
    throw new Error('WHOIS chỉ hỗ trợ tên miền, không hỗ trợ địa chỉ IP')
  }
  if (value.length > 253 || !value.includes('.')) throw new Error('Tên miền không hợp lệ')
  const labels = value.split('.')
  if (!labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
    throw new Error('Tên miền không hợp lệ')
  }
  return value
}

export function normalizeWhois(domain: string, info: JsonRecord): JsonRecord {
  const dnsValue = info.dns
  return {
    success: true,
    action: 'whois',
    domain: textValue(info.domainName) || domain,
    idnDomain: textValue(info.idnDomainName),
    existed: info.existed === true,
    issuedDate: textValue(info.issuedDate),
    expiredDate: textValue(info.expiredDate),
    renewalDeadline: textValue(info.renewalDeadline),
    registrarName: textValue(info.registrarName),
    registrarEnUrl: textValue(info.registrarEnUrl),
    registrarViUrl: textValue(info.registrarViUrl),
    registrantName: textValue(info.registrantName),
    status: statusValue(info.status),
    dnssec: boolValue(info.dnssec),
    dns: textValue(dnsValue),
    dnsServers: stringList(dnsValue),
    reason: textValue(info.reason),
    provider: 'WHOIS API',
  }
}

export function formatWhoisText(result: JsonRecord): string {
  const dnsServers = stringList(result.dnsServers)
  return [
    `WHOIS · ${textValue(result.domain) || '—'}`,
    `IDN: ${textValue(result.idnDomain) || '—'}`,
    `Trạng thái: ${textValue(result.status) || (result.existed === false ? 'Chưa đăng ký' : '—')}`,
    `Ngày đăng ký: ${formatWhoisDate(result.issuedDate) || '—'}`,
    `Ngày hết hạn: ${formatWhoisDate(result.expiredDate) || '—'}`,
    `Hạn gia hạn: ${formatWhoisDate(result.renewalDeadline) || '—'}`,
    `Nhà đăng ký: ${textValue(result.registrarName) || '—'}`,
    `Chủ thể: ${textValue(result.registrantName) || '—'}`,
    `DNSSEC: ${result.dnssec === true ? 'Đã bật' : result.dnssec === false ? 'Chưa bật' : '—'}`,
    `Nameserver: ${dnsServers.length ? dnsServers.join(', ') : '—'}`,
    `Ghi chú: ${textValue(result.reason) || '—'}`,
  ].join('\n')
}

function apiError(status: number, message: string): Error {
  if (status === 401 || status === 403) return new Error('WHOIS API từ chối yêu cầu tra cứu')
  if (status === 429) return new Error('WHOIS API đang giới hạn tần suất. Hãy thử lại sau')
  if (status === 503) return new Error('WHOIS API tạm thời không khả dụng (HTTP 503). Hãy thử lại sau')
  return new Error(message || `WHOIS API trả về HTTP ${status}`)
}

export async function lookupWhois(
  input: string,
  timeoutMs: number,
  onProgress?: (event: CheckProgress) => void,
  signal?: AbortSignal,
): Promise<JsonRecord> {
  const domain = parseWhoisDomain(input)
  const endpoint = whoisApiEndpoint()
  if (!endpoint) throw new Error('Bản build chưa cấu hình WHOIS API endpoint')
  const scope = withTimeout(timeoutMs, signal)
  onProgress?.({ text: `Đang tra cứu WHOIS cho ${domain}...` })
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: whoisDomainInfoMutation,
        variables: { domainName: domain },
      }),
      signal: scope.signal,
      cache: 'no-store',
      credentials: 'omit',
    })
    let payload: JsonRecord = {}
    try {
      payload = record(await response.json())
    } catch {}
    if (!response.ok) throw apiError(response.status, textValue(record(payload.error).message))
    const errors = Array.isArray(payload.errors) ? payload.errors : []
    const errorMessage = errors
      .map((item) => textValue(record(item).message))
      .filter(Boolean)
      .join(' ')
    const data = record(payload.data)
    const info = record(data.getDomainInfo)
    if (!Object.keys(info).length) {
      // An unregistered domain makes the Portal resolver return a null
      // `getDomainInfo` plus a GraphQL non-null violation. Treat that as a real
      // result ("not registered") instead of a failed lookup, matching the
      // behaviour of the public WHOIS page.
      const returnedData = Object.prototype.hasOwnProperty.call(payload, 'data') && payload.data !== null
      const nullDomainInfo = returnedData &&
        (data.getDomainInfo === null || data.getDomainInfo === undefined)
      const nonNullViolation = /not\s*null|object\s*required|cannot\s*return\s*null/i.test(errorMessage)
      if (nullDomainInfo && (!errors.length || nonNullViolation)) {
        const result = normalizeWhois(domain, {
          domainName: domain,
          existed: false,
          reason: 'Tên miền này chưa được đăng ký.',
        })
        result.text = formatWhoisText(result)
        return result
      }
      if (errors.length) throw new Error(errorMessage || 'WHOIS API trả về lỗi')
      throw new Error('WHOIS API không trả về thông tin tên miền')
    }
    if (errors.length) throw new Error(errorMessage || 'WHOIS API trả về lỗi')
    const result = normalizeWhois(domain, info)
    result.text = formatWhoisText(result)
    return result
  } catch (error) {
    const abort = abortError(scope, signal, 'Tra cứu WHOIS')
    if (abort) throw abort
    throw error
  } finally {
    scope.cleanup()
  }
}
