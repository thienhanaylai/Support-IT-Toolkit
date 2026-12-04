import type { CheckProgress } from '../progress'
import { isIPAddress } from './dns-lookup'

export const checkHostModes = ['ping', 'http', 'tcp', 'udp', 'dns', 'ip_info'] as const
export type CheckHostMode = typeof checkHostModes[number]
export const checkHostMaxNodes = 50
export const checkHostRecordTypes = [
  'ALL', 'A/AAAA', 'A', 'AAAA', 'NS', 'CNAME', 'SOA', 'MX', 'TXT', 'SRV', 'CAA', 'DNSKEY', 'SPF', 'ANY',
] as const
export type CheckHostRecordType = typeof checkHostRecordTypes[number]
type CheckHostQueryRecordType = Exclude<CheckHostRecordType, 'ALL'>

export const checkHostRecordTypeLabels: Record<CheckHostRecordType, string> = {
  ALL: 'Tất cả bản ghi',
  'A/AAAA': 'A/AAAA',
  A: 'A',
  AAAA: 'AAAA',
  NS: 'NS',
  CNAME: 'CNAME',
  SOA: 'SOA',
  MX: 'MX',
  TXT: 'TXT',
  SRV: 'SRV',
  CAA: 'CAA',
  DNSKEY: 'DNSKEY',
  SPF: 'SPF',
  ANY: 'ANY',
}

const checkHostAllRecordQueries: CheckHostQueryRecordType[] = [
  'A', 'AAAA', 'NS', 'CNAME', 'SOA', 'MX', 'TXT', 'SRV', 'CAA', 'DNSKEY', 'SPF',
]

export const checkHostRegions = ['all', 'vietnam', 'asia', 'europe', 'america'] as const
export type CheckHostRegion = typeof checkHostRegions[number]

export const checkHostModeLabels: Record<CheckHostMode, string> = {
  ping: 'Ping (ICMP)',
  http: 'HTTP',
  tcp: 'TCP',
  udp: 'UDP',
  dns: 'Record',
  ip_info: 'IP Info',
}

export const checkHostRegionLabels: Record<CheckHostRegion, string> = {
  all: 'Tất cả',
  vietnam: 'Việt Nam',
  asia: 'Châu Á',
  europe: 'Châu Âu',
  america: 'Châu Mỹ',
}

const regionCountries: Record<Exclude<CheckHostRegion, 'all'>, Set<string>> = {
  vietnam: new Set(['vn']),
  asia: new Set(['az', 'hk', 'id', 'il', 'in', 'ir', 'jp', 'kz', 'sg', 'tr', 'vn']),
  europe: new Set([
    'at', 'bg', 'ch', 'de', 'es', 'fr', 'gb', 'hu', 'is', 'it', 'md', 'nl',
    'pl', 'pt', 'ro', 'rs', 'ru', 'se', 'si', 'ua', 'uk',
  ]),
  america: new Set(['br', 'ca', 'us']),
}

const schemePorts: Record<string, number> = {
  http: 80,
  https: 443,
  ftp: 21,
  smtp: 25,
  smtps: 465,
  ssh: 22,
  dns: 53,
}

export function safeCheckHostMode(value: unknown): CheckHostMode {
  return typeof value === 'string' && checkHostModes.includes(value as CheckHostMode)
    ? value as CheckHostMode
    : 'ping'
}

export function safeCheckHostRegion(value: unknown): CheckHostRegion {
  return typeof value === 'string' && checkHostRegions.includes(value as CheckHostRegion)
    ? value as CheckHostRegion
    : 'all'
}

export function safeCheckHostNodeCount(value: unknown): number {
  const number = Number(value)
  return Number.isFinite(number) ? Math.min(checkHostMaxNodes, Math.max(1, Math.trunc(number))) : checkHostMaxNodes
}

export function safeCheckHostRecordType(value: unknown): CheckHostRecordType {
  return typeof value === 'string' && checkHostRecordTypes.includes(value as CheckHostRecordType)
    ? value as CheckHostRecordType
    : 'A/AAAA'
}

export type CheckHostTarget = {
  host: string
  display: string
  port?: number
  origin?: string
}

export function buildCheckHostConnectionTarget(
  mode: 'tcp' | 'udp',
  input: string,
  portValue: unknown,
): string {
  const port = Number(portValue)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Cổng ${mode.toUpperCase()} phải là số từ 1 đến 65535`)
  }
  const host = parseCheckHostTarget('ping', input).host
  return `${host.includes(':') ? `[${host}]` : host}:${port}`
}

function validDomain(value: string, allowUnderscore = false): boolean {
  const name = value.replace(/\.$/, '')
  if (!name || name.length > 253) return false
  const labelPattern = allowUnderscore
    ? /^(?:_[a-z0-9-]{1,62}|[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)$/i
    : /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i
  return name.split('.').every(label => labelPattern.test(label))
}

export function parseCheckHostTarget(mode: CheckHostMode, input: string): CheckHostTarget {
  const raw = input.trim()
  if (!raw) throw new Error('Nhập domain hoặc địa chỉ IP cần kiểm tra')
  const bareIP = raw.replace(/^\[|\]$/g, '')
  if (isIPAddress(bareIP)) {
    if (mode === 'dns') throw new Error('Record chỉ nhận tên miền, không nhận địa chỉ IP')
    if (mode === 'tcp' || mode === 'udp') {
      throw new Error(`${mode.toUpperCase()} cần cổng hợp lệ, ví dụ [${bareIP}]:443`)
    }
    const httpTarget = bareIP.includes(':') ? `https://[${bareIP}]/` : `https://${bareIP}/`
    return {
      host: bareIP,
      display: mode === 'http' ? httpTarget : bareIP,
      origin: mode === 'http' ? httpTarget : undefined,
    }
  }
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw)
  const candidate = hasScheme ? raw : `https://${raw}`
  let url: URL
  try {
    url = new URL(candidate)
  } catch {
    throw new Error('Domain/IP không hợp lệ')
  }
  if (url.username || url.password) throw new Error('Không hỗ trợ địa chỉ có thông tin đăng nhập')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (!host) throw new Error('Địa chỉ không có host')
  if (!isIPAddress(host) && !validDomain(host, mode === 'dns')) throw new Error('Domain/IP không hợp lệ')
  if (mode === 'dns' && isIPAddress(host)) throw new Error('Record chỉ nhận tên miền, không nhận địa chỉ IP')
  const authority = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/)[0]
  const rawPortMatch = authority.match(/:(\d{1,5})$/)
  const explicitPort = url.port
    ? Number(url.port)
    : rawPortMatch
      ? Number(rawPortMatch[1])
      : undefined
  const defaultPort = hasScheme ? schemePorts[url.protocol.replace(':', '')] : undefined
  const port = mode === 'tcp' || mode === 'udp'
    ? explicitPort ?? defaultPort
    : mode === 'http'
      ? explicitPort
      : undefined
  if ((mode === 'tcp' || mode === 'udp') && (!port || !Number.isInteger(port) || port < 1 || port > 65535)) {
    throw new Error(`${mode.toUpperCase()} cần cổng hợp lệ, ví dụ example.com:443 hoặc 8.8.8.8:53`)
  }
  return {
    host,
    display: mode === 'http' ? url.href : port ? `${host}:${port}` : host,
    port,
    origin: mode === 'http' ? url.href : undefined,
  }
}

type NodeMeta = {
  id: string
  countryCode: string
  country: string
  city: string
  ip: string
  asn: string
}

export type CheckHostNodeResult = NodeMeta & {
  state: 'ok' | 'warn' | 'fail' | 'pending'
  latencyMs?: number
  minLatencyMs?: number
  avgLatencyMs?: number
  maxLatencyMs?: number
  sent?: number
  received?: number
  loss?: number
  address?: string
  message?: string
  records?: string[]
  statusCode?: number
  statusText?: string
  ttl?: number
}

type ParsedNode = Omit<CheckHostNodeResult, keyof NodeMeta>

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function safeReportLink(value: unknown): string {
  const candidate = text(value)
  try {
    const url = new URL(candidate)
    const checkHostNet = url.hostname === 'check-host.net' && url.pathname.startsWith('/check-report/')
    const checkHostCC = url.hostname === 'check-host.cc' && /^\/report\/[a-f0-9-]+\/?$/i.test(url.pathname)
    return url.protocol === 'https:' && (checkHostNet || checkHostCC) ? url.href : ''
  } catch {
    return ''
  }
}

function round(value: number): number {
  return Math.max(0, Math.round(value))
}

function roundTenth(value: number): number {
  return Math.max(0, Math.round(value * 10) / 10)
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
}

function parseNodeMeta(id: string, value: unknown): NodeMeta {
  if (Array.isArray(value)) {
    return {
      id,
      countryCode: text(value[0]).toLowerCase(),
      country: text(value[1]) || id.split('.')[0].toUpperCase(),
      city: text(value[2]),
      ip: text(value[3]),
      asn: text(value[4]),
    }
  }
  const record = asRecord(value)
  const location = asArray(record?.location)
  return {
    id,
    countryCode: text(location[0]).toLowerCase(),
    country: text(location[1]) || id.split('.')[0].toUpperCase(),
    city: text(location[2]),
    ip: text(record?.ip),
    asn: text(record?.asn),
  }
}

function parsePing(value: unknown): ParsedNode {
  const outer = asArray(value)
  const rawAttempts = asArray(outer[0])
  if (!rawAttempts.length) return { state: 'fail', message: 'Không có phản hồi' }
  if (rawAttempts.length === 1 && rawAttempts[0] === null) {
    return { state: 'fail', message: 'Không phân giải được tên miền' }
  }
  const times: number[] = []
  let failed = 0
  let address = ''
  for (const rawAttempt of rawAttempts) {
    const attempt = asArray(rawAttempt)
    const status = text(attempt[0])
    const seconds = Number(attempt[1])
    if (status === 'OK' && Number.isFinite(seconds)) times.push(seconds)
    else failed++
    if (text(attempt[2])) address = text(attempt[2])
  }
  const total = rawAttempts.length
  const okCount = times.length
  const loss = total ? Math.round((failed / total) * 100) : 100
  const timesMs = times.map((time) => time * 1000)
  const minLatencyMs = timesMs.length ? roundTenth(Math.min(...timesMs)) : undefined
  const avgLatencyMs = timesMs.length ? roundTenth(average(timesMs)) : undefined
  const maxLatencyMs = timesMs.length ? roundTenth(Math.max(...timesMs)) : undefined
  return {
    state: okCount === 0 ? 'fail' : failed === 0 ? 'ok' : 'warn',
    latencyMs: avgLatencyMs === undefined ? undefined : round(avgLatencyMs),
    minLatencyMs,
    avgLatencyMs,
    maxLatencyMs,
    sent: total,
    received: okCount,
    loss,
    address: address || undefined,
    message: `${okCount}/${total} phản hồi${loss ? ` · mất ${loss}%` : ''}`,
  }
}

function parseHTTP(value: unknown): ParsedNode {
  const outer = asArray(value)
  const first = asArray(outer[0]).length ? asArray(outer[0]) : outer
  if (!first.length || first[0] === null) return { state: 'fail', message: 'Không có phản hồi HTTP' }
  const success = Number(first[0]) === 1
  const seconds = Number(first[1])
  const message = text(first[2])
  const statusCode = Number(first[3])
  const address = text(first[4])
  const code = Number.isFinite(statusCode) && statusCode > 0 ? statusCode : undefined
  return {
    state: !success ? 'fail' : code !== undefined && code >= 400 ? 'warn' : 'ok',
    latencyMs: Number.isFinite(seconds) ? round(seconds * 1000) : undefined,
    address: address || undefined,
    statusCode: code,
    statusText: message || undefined,
    message: [code, message].filter(Boolean).join(' ') || (success ? 'Kết nối thành công' : 'Kết nối thất bại'),
  }
}

function parseConnection(value: unknown, udp = false): ParsedNode {
  const outer = asArray(value)
  const first = asRecord(outer[0]) ?? asRecord(value)
  if (!first) return { state: 'fail', message: 'Không có kết quả kết nối' }
  if (text(first.error)) return { state: 'fail', message: text(first.error) }
  if (udp) {
    return {
      state: 'ok',
      address: text(first.address) || undefined,
      message: 'Mở hoặc được lọc',
    }
  }
  if (Number(first.timeout) === 1) return { state: 'fail', message: 'Timeout' }
  const seconds = Number(first.time)
  if (!Number.isFinite(seconds)) return { state: 'fail', message: 'Không kết nối được' }
  return {
    state: 'ok',
    latencyMs: round(seconds * 1000),
    address: text(first.address) || undefined,
    message: 'Kết nối thành công',
  }
}

function parseDNS(value: unknown): ParsedNode {
  const outer = asArray(value)
  const first = asRecord(outer[0]) ?? asRecord(value)
  if (!first) return { state: 'fail', message: 'Không có kết quả DNS' }
  const records: string[] = []
  for (const [type, values] of Object.entries(first)) {
    if (type === 'TTL') continue
    for (const item of asArray(values)) {
      const record = text(item)
      if (record) records.push(`${type} ${record}`)
    }
  }
  const ttl = Number(first.TTL)
  return {
    state: records.length ? 'ok' : 'fail',
    records,
    ttl: Number.isFinite(ttl) ? ttl : undefined,
    message: records.length
      ? `${records.length} bản ghi${Number.isFinite(ttl) ? ` · TTL ${ttl}` : ''}`
      : 'Không tìm thấy bản ghi A/AAAA/PTR',
  }
}

function numberValue(value: unknown): number | undefined {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function dnsRecordValue(type: CheckHostRecordType, value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim()
  if (Array.isArray(value)) return value.map(item => dnsRecordValue(type, item)).filter(Boolean).join(' ')
  const record = asRecord(value)
  if (!record) return ''
  const actualType = safeCheckHostRecordType(text(record.type) || type)
  const string = (key: string) => text(record[key])
  const number = (key: string) => numberValue(record[key])
  if (actualType === 'A' || actualType === 'AAAA' || actualType === 'A/AAAA') {
    return string('address') || string('value')
  }
  if (actualType === 'NS') {
    return string('ns') || string('nsdname') || string('target') || string('host') || string('value')
  }
  if (actualType === 'CNAME') {
    return string('domain') || string('cname') || string('target') || string('value')
  }
  if (actualType === 'MX') {
    const priority = number('priority') ?? number('preference')
    const exchange = string('exchange') || string('target') || '.'
    return `${priority ?? 0} ${exchange}`
  }
  if (actualType === 'TXT' || actualType === 'SPF') {
    // Check-Host.cc returns TXT as { ttl, data } instead of a typed record array.
    return string('txt') || string('text') || string('value') || string('data') ||
      dnsRecordValue(actualType, record.strings)
  }
  if (actualType === 'SRV') {
    return [
      number('priority') ?? 0,
      number('weight') ?? 0,
      number('port') ?? 0,
      string('target') || '.',
    ].join(' ')
  }
  if (actualType === 'CAA') {
    return [
      number('flags') ?? number('flag') ?? 0,
      string('tag'),
      string('value') ? `"${string('value')}"` : '',
    ].filter(part => part !== '').join(' ')
  }
  if (actualType === 'SOA') {
    return [
      string('mname') || string('primary') || string('nsname') || string('ns'),
      string('rname') || string('hostmaster') || string('admin'),
      number('serial'),
      number('refresh'),
      number('retry'),
      number('expire') ?? number('expiration'),
      number('minimum') ?? number('min_ttl'),
    ].filter(part => part !== '' && part !== undefined).join(' ')
  }
  if (actualType === 'DNSKEY') {
    return [
      number('flags'),
      number('protocol'),
      number('algorithm'),
      string('public_key') || string('publicKey') || string('key'),
    ].filter(part => part !== '' && part !== undefined).join(' ')
  }
  const values = Object.entries(record)
    .filter(([key]) => !['ttl', 'type', 'name'].includes(key))
    .map(([key, item]) => {
      const formatted = dnsRecordValue(actualType, item)
      return formatted ? `${key}=${formatted}` : ''
    })
    .filter(Boolean)
  return values.join(' ')
}

export function parseCheckHostCCDNS(value: unknown, recordType: CheckHostRecordType): ParsedNode {
  const result = asRecord(value)
  const checks = asRecord(result?.checks)
  if (!checks) return { state: 'pending', message: 'Đang chờ kết quả' }
  const error = text(checks.errortext)
  if (Number(checks.status) !== 1) {
    return { state: 'fail', message: error || 'Node không thể truy vấn bản ghi' }
  }
  const records: string[] = []
  const ttls: number[] = []
  // Most record types arrive as an array, but TXT and SOA arrive as one object.
  const items = Array.isArray(checks.data)
    ? checks.data
    : checks.data && typeof checks.data === 'object' ? [checks.data] : []
  for (const item of items) {
    const itemRecord = asRecord(item)
    const actualType = safeCheckHostRecordType(text(itemRecord?.type) || recordType)
    const formatted = dnsRecordValue(actualType, item)
    if (formatted) records.push(`${actualType} ${formatted}`)
    const ttl = numberValue(itemRecord?.ttl)
    if (ttl !== undefined) ttls.push(ttl)
  }
  const ttl = ttls.length ? Math.min(...ttls) : undefined
  return {
    state: records.length ? 'ok' : 'fail',
    records,
    ttl,
    message: records.length
      ? `${records.length} bản ghi${ttl !== undefined ? ` · TTL thấp nhất ${ttl}` : ''}`
      : 'Không tìm thấy bản ghi',
  }
}

export function parseCheckHostNodeResult(mode: CheckHostMode, value: unknown): ParsedNode {
  if (value === null || value === undefined) return { state: 'pending', message: 'Đang chờ kết quả' }
  if (mode === 'ping') return parsePing(value)
  if (mode === 'http') return parseHTTP(value)
  if (mode === 'tcp') return parseConnection(value)
  if (mode === 'udp') return parseConnection(value, true)
  return parseDNS(value)
}

function nodeLabel(node: NodeMeta): string {
  return [node.country, node.city].filter(Boolean).join(' · ') || node.id
}

function stateLabel(state: CheckHostNodeResult['state']): string {
  if (state === 'ok') return 'OK'
  if (state === 'warn') return 'Cảnh báo'
  if (state === 'fail') return 'Lỗi'
  return 'Đang chờ'
}

export function formatCheckHostText(result: Record<string, unknown>): string {
  const nodes = Array.isArray(result.nodes)
    ? result.nodes.filter((node): node is CheckHostNodeResult =>
      Boolean(node) && typeof node === 'object' && typeof (node as CheckHostNodeResult).id === 'string')
    : []
  const lines = [
    `Check-Host ${String(result.modeLabel ?? result.mode ?? '')} · ${String(result.host ?? '—')}`,
    `Node: ${String(result.nodeCount ?? nodes.length)} · OK: ${String(result.okCount ?? 0)} · ` +
      `Cảnh báo: ${String(result.warnCount ?? 0)} · Lỗi: ${String(result.failedCount ?? 0)}` +
      `${Number(result.pendingCount) ? ` · Đang chờ: ${String(result.pendingCount)}` : ''}`,
  ]
  if (typeof result.avgLatencyMs === 'number' && result.avgLatencyMs > 0) {
    lines.push(`Độ trễ: min ${String(result.minLatencyMs)} ms · avg ${String(result.avgLatencyMs)} ms · max ${String(result.maxLatencyMs)} ms`)
  }
  const reportLinks = Array.isArray(result.permanentLinks)
    ? result.permanentLinks.filter((link): link is string => typeof link === 'string' && Boolean(link))
    : typeof result.permanentLink === 'string' && result.permanentLink
      ? [result.permanentLink]
      : []
  reportLinks.forEach((link, index) => {
    lines.push(reportLinks.length === 1 ? `Báo cáo: ${link}` : `Báo cáo ${index + 1}: ${link}`)
  })
  lines.push('', 'NODE\tTRẠNG THÁI\tĐỘ TRỄ\tCHI TIẾT')
  for (const node of nodes) {
    const details = node.records?.length ? node.records.join(', ') : node.message ?? ''
    lines.push([
      `${node.countryCode ? `[${node.countryCode.toUpperCase()}] ` : ''}${nodeLabel(node)}${node.asn ? ` (${node.asn})` : ''}`,
      stateLabel(node.state),
      node.latencyMs !== undefined ? `${node.latencyMs} ms` : '—',
      details,
    ].join('\t'))
  }
  return lines.join('\n')
}

async function requestJSON(url: string, signal: AbortSignal | undefined, timeoutMs: number): Promise<Record<string, unknown>> {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const onAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  try {
    const response = await fetch(url, {
      cache: 'no-store',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) {
      if (response.status === 429) {
        throw new Error('check-host.net đang giới hạn tần suất. Hãy thử lại sau ít phút.')
      }
      throw new Error(`check-host.net trả về HTTP ${response.status}`)
    }
    const data = await response.json()
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('check-host.net trả về dữ liệu không hợp lệ')
    }
    return data as Record<string, unknown>
  } catch (error) {
    if (timedOut) throw new Error('check-host.net hết thời gian chờ')
    if (signal?.aborted) throw new Error('Đã hủy kiểm tra.')
    throw error
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

async function requestCheckHostCCJSON(
  url: string,
  signal: AbortSignal | undefined,
  timeoutMs: number,
  body?: Record<string, unknown>,
  retryCount = 0,
): Promise<Record<string, unknown>> {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const onAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  try {
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      credentials: 'omit',
      headers: body
        ? { Accept: 'application/json', 'Content-Type': 'application/json' }
        : { Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })
    if (!response.ok) {
      if (response.status === 429) {
        if (retryCount < 3) {
          const retryAfter = Number(response.headers?.get?.('Retry-After'))
          await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 10_000, signal)
          return requestCheckHostCCJSON(url, signal, timeoutMs, body, retryCount + 1)
        }
        throw new Error('check-host.cc đang giới hạn tần suất. Hãy thử lại sau ít phút.')
      }
      throw new Error(`check-host.cc trả về HTTP ${response.status}`)
    }
    const data = await response.json()
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('check-host.cc trả về dữ liệu không hợp lệ')
    }
    return data as Record<string, unknown>
  } catch (error) {
    if (timedOut) throw new Error('check-host.cc hết thời gian chờ')
    if (signal?.aborted) throw new Error('Đã hủy kiểm tra.')
    throw error
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Đã hủy kiểm tra.'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new Error('Đã hủy kiểm tra.'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

let cachedNodes: NodeMeta[] | null = null
let cachedCheckHostCCNodes: Array<NodeMeta & { continent: string }> | null = null

async function loadNodes(signal: AbortSignal | undefined): Promise<NodeMeta[]> {
  if (cachedNodes?.length) return cachedNodes
  const data = await requestJSON('https://check-host.net/nodes/hosts', signal, 15_000)
  const nodes = Object.entries(asRecord(data.nodes) ?? {}).map(([id, value]) => parseNodeMeta(id, value))
  if (!nodes.length) throw new Error('Không đọc được danh sách node của check-host.net')
  cachedNodes = nodes
  return nodes
}

async function loadCheckHostCCNodes(signal: AbortSignal | undefined): Promise<Array<NodeMeta & { continent: string }>> {
  if (cachedCheckHostCCNodes?.length) return cachedCheckHostCCNodes
  const response = await requestCheckHostCCJSON('https://api.check-host.cc/locations', signal, 15_000)
  const nodes = asArray(response.locationlist).flatMap((value) => {
    const record = asRecord(value)
    const id = text(record?.locationname)
    if (!id) return []
    return [{
      id,
      continent: text(record?.continent).toUpperCase(),
      countryCode: text(record?.countryCode).toLowerCase(),
      country: text(record?.country),
      city: text(record?.city),
      ip: text(record?.hostname),
      asn: text(record?.asn),
    }]
  })
  if (!nodes.length) throw new Error('Không đọc được danh sách node của check-host.cc')
  cachedCheckHostCCNodes = nodes
  return nodes
}

function selectCheckHostCCRecordNode(
  nodes: Array<NodeMeta & { continent: string }>,
): NodeMeta & { continent: string } {
  // Check-Host.cc currently has no Vietnam node. Prefer nearby Singapore,
  // then another Asian node, and finally any available node.
  return nodes.find(node => node.countryCode === 'sg') ??
    nodes.find(node => node.continent === 'AS') ??
    nodes[0]
}

async function queryCheckHostCCRecord(
  target: CheckHostTarget,
  meta: NodeMeta,
  recordType: CheckHostQueryRecordType,
  signal?: AbortSignal,
): Promise<{
  requestId: string
  permanentLink: string
  node: ParsedNode
}> {
  const created = await requestCheckHostCCJSON('https://api.check-host.cc/dns', signal, 20_000, {
    target: target.host,
    querymethod: recordType,
    region: [meta.id],
    timeout: 5000,
  })
  if (created.success !== true || Number(created.status) !== 200) {
    throw new Error(text(created.message) || `check-host.cc không nhận truy vấn ${recordType}`)
  }
  const requestId = text(created.uuid)
  if (!requestId) throw new Error(`check-host.cc không trả về mã truy vấn ${recordType}`)
  let rawResults: Record<string, unknown> = {}
  for (let attempt = 0; attempt < 30; attempt++) {
    await sleep(1_500, signal)
    const report = await requestCheckHostCCJSON(
      `https://api.check-host.cc/report/${encodeURIComponent(requestId)}`,
      signal,
      15_000,
    )
    rawResults = asRecord(report.data) ?? {}
    if (asRecord(asRecord(rawResults[meta.id])?.checks)) break
  }
  return {
    requestId,
    permanentLink: safeReportLink(created.reportURL),
    node: parseCheckHostCCDNS(rawResults[meta.id], recordType),
  }
}

async function checkHostAllRecords(
  target: CheckHostTarget,
  meta: NodeMeta,
  started: number,
  onProgress?: (event: CheckProgress) => void,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  const records: string[] = []
  const ttls: number[] = []
  const requestIds: string[] = []
  const permanentLinks: string[] = []
  const errors: string[] = []
  const total = checkHostAllRecordQueries.length
  const mergedNode = (completed: number, final = false): CheckHostNodeResult => ({
    ...meta,
    state: records.length ? (errors.length ? 'warn' : 'ok') : final ? 'fail' : 'pending',
    records: [...records],
    ...(ttls.length ? { ttl: Math.min(...ttls) } : {}),
    message: records.length
      ? `${records.length} bản ghi · ${completed}/${total} loại đã kiểm tra`
      : final ? 'Không tìm thấy bản ghi' : `Đã kiểm tra ${completed}/${total} loại`,
  })
  const liveResult = (completed: number): Record<string, unknown> => ({
    mode: 'dns',
    modeLabel: checkHostRecordTypeLabels.ALL,
    recordType: 'ALL',
    nodes: [mergedNode(completed)],
  })

  onProgress?.({
    text: `Đang kiểm tra toàn bộ ${total} loại bản ghi qua node ${meta.country || meta.id}...`,
    completed: 0,
    total,
    checkHostResult: liveResult(0),
  })
  for (const [index, queryType] of checkHostAllRecordQueries.entries()) {
    onProgress?.({
      text: `Đang kiểm tra Record ${queryType} · ${index + 1}/${total}...`,
      completed: index,
      total,
      checkHostResult: liveResult(index),
    })
    try {
      const query = await queryCheckHostCCRecord(target, meta, queryType, signal)
      requestIds.push(query.requestId)
      if (query.permanentLink) permanentLinks.push(query.permanentLink)
      for (const record of query.node.records ?? []) {
        if (!records.includes(record)) records.push(record)
      }
      if (query.node.ttl !== undefined) ttls.push(query.node.ttl)
    } catch (cause) {
      if (signal?.aborted) throw cause
      errors.push(`${queryType}: ${cause instanceof Error ? cause.message : String(cause)}`)
    }
    onProgress?.({
      text: `Đã kiểm tra ${index + 1}/${total} loại bản ghi · tìm thấy ${records.length} bản ghi.`,
      completed: index + 1,
      total,
      checkHostResult: liveResult(index + 1),
    })
  }

  const node = mergedNode(total, true)
  const result: Record<string, unknown> = {
    success: true,
    action: 'check_host',
    mode: 'dns',
    modeLabel: checkHostRecordTypeLabels.ALL,
    recordType: 'ALL',
    host: target.display,
    region: 'single',
    regionLabel: [meta.country, meta.city].filter(Boolean).join(' · ') || meta.id,
    requestId: requestIds[0] ?? '',
    requestIds,
    permanentLinks,
    nodeCount: 1,
    okCount: node.state === 'ok' ? 1 : 0,
    warnCount: node.state === 'warn' ? 1 : 0,
    failedCount: node.state === 'fail' ? 1 : 0,
    pendingCount: 0,
    durationMs: round(performance.now() - started),
    nodes: [node],
    ...(errors.length ? { errors } : {}),
    note: `Đã kiểm tra ${total} loại Record qua một node ` +
      `${[meta.country, meta.city].filter(Boolean).join(' · ') || meta.id} của check-host.cc.`,
  }
  result.text = formatCheckHostText(result)
  return result
}

async function checkHostRecord(
  target: CheckHostTarget,
  recordType: CheckHostRecordType,
  started: number,
  onProgress?: (event: CheckProgress) => void,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  onProgress?.({ text: 'Đang chọn node Record gần Việt Nam...' })
  const available = await loadCheckHostCCNodes(signal)
  if (!available.length) throw new Error('check-host.cc không có node Record khả dụng')
  const meta = selectCheckHostCCRecordNode(available)
  if (recordType === 'ALL') {
    return checkHostAllRecords(target, meta, started, onProgress, signal)
  }
  onProgress?.({ text: `Đang gửi truy vấn Record ${recordType} qua node ${meta.country || meta.id}...` })
  const created = await requestCheckHostCCJSON('https://api.check-host.cc/dns', signal, 20_000, {
    target: target.host,
    querymethod: recordType,
    region: [meta.id],
    timeout: 5000,
  })
  if (created.success !== true || Number(created.status) !== 200) {
    throw new Error(text(created.message) || 'check-host.cc không nhận yêu cầu truy vấn Record')
  }
  const requestId = text(created.uuid)
  if (!requestId) throw new Error('check-host.cc không trả về mã yêu cầu')
  const permanentLink = safeReportLink(created.reportURL)
  const liveResult = (rawResults: Record<string, unknown>): Record<string, unknown> => ({
    mode: 'dns',
    modeLabel: `Record ${recordType}`,
    recordType,
    permanentLink,
    nodes: [{
      ...meta,
      ...parseCheckHostCCDNS(rawResults[meta.id], recordType),
    }],
  })
  onProgress?.({
    text: `Đã gửi truy vấn tới node ${meta.country || meta.id} · đang chờ kết quả...`,
    completed: 0,
    total: 1,
    checkHostResult: liveResult({}),
  })

  let rawResults: Record<string, unknown> = {}
  let pending = 1
  for (let attempt = 0; attempt < 30; attempt++) {
    await sleep(1_500, signal)
    const report = await requestCheckHostCCJSON(
      `https://api.check-host.cc/report/${encodeURIComponent(requestId)}`,
      signal,
      15_000,
    )
    rawResults = asRecord(report.data) ?? {}
    pending = asRecord(asRecord(rawResults[meta.id])?.checks) ? 0 : 1
    onProgress?.({
      text: pending
        ? 'Đang chờ kết quả Record...'
        : `Đã nhận kết quả từ node ${meta.country || meta.id}.`,
      completed: 1 - pending,
      total: 1,
      checkHostResult: liveResult(rawResults),
    })
    if (!pending) break
  }

  const nodes: CheckHostNodeResult[] = [{
    ...meta,
    ...parseCheckHostCCDNS(rawResults[meta.id], recordType),
  }]
  const okCount = nodes.filter(node => node.state === 'ok').length
  const warnCount = nodes.filter(node => node.state === 'warn').length
  const failedCount = nodes.filter(node => node.state === 'fail').length
  const pendingCount = nodes.filter(node => node.state === 'pending').length
  const result: Record<string, unknown> = {
    success: true,
    action: 'check_host',
    mode: 'dns',
    modeLabel: `Record ${recordType}`,
    recordType,
    host: target.display,
    region: 'single',
    regionLabel: [meta.country, meta.city].filter(Boolean).join(' · ') || meta.id,
    requestId,
    permanentLink,
    nodeCount: nodes.length,
    okCount,
    warnCount,
    failedCount,
    pendingCount,
    durationMs: round(performance.now() - started),
    nodes,
    note: `Kết quả Record do node ${[meta.country, meta.city].filter(Boolean).join(' · ') || meta.id} ` +
      'của check-host.cc truy vấn qua resolver cục bộ.',
  }
  result.text = formatCheckHostText(result)
  return result
}

function buildCheckURL(
  mode: CheckHostMode,
  target: CheckHostTarget,
  nodeCount: number,
  nodeIds: string[],
): string {
  const host = mode === 'http'
    ? target.origin ?? `https://${target.host}`
    : mode === 'tcp' || mode === 'udp'
      ? `${isIPAddress(target.host) && target.host.includes(':') ? `[${target.host}]` : target.host}:${target.port}`
      : target.host
  const params = new URLSearchParams({ host, max_nodes: String(nodeCount) })
  for (const id of nodeIds) params.append('node', id)
  return `https://check-host.net/check-${mode}?${params.toString()}`
}

export async function checkHost(
  input: string,
  mode: CheckHostMode,
  nodeCount: number,
  region: CheckHostRegion,
  onProgress?: (event: CheckProgress) => void,
  signal?: AbortSignal,
  recordType: CheckHostRecordType = 'A/AAAA',
): Promise<Record<string, unknown>> {
  if (mode === 'ip_info') throw new Error('IP Info phải dùng API IPGeolocation.io')
  const target = parseCheckHostTarget(mode, input)
  const count = safeCheckHostNodeCount(nodeCount)
  const started = performance.now()
  if (mode === 'dns') {
    return checkHostRecord(
      target,
      safeCheckHostRecordType(recordType),
      started,
      onProgress,
      signal,
    )
  }
  let nodeIds: string[] = []
  if (region !== 'all') {
    onProgress?.({ text: 'Đang tải danh sách node theo khu vực...' })
    const nodes = await loadNodes(signal)
    nodeIds = nodes
      .filter((node) => regionCountries[region].has(node.countryCode))
      .slice(0, count)
      .map((node) => node.id)
    if (!nodeIds.length) throw new Error(`Không có node nào thuộc khu vực ${checkHostRegionLabels[region]}`)
  }
  const requestURL = buildCheckURL(mode, target, nodeIds.length || count, nodeIds)
  onProgress?.({ text: `Đang gửi ${checkHostModeLabels[mode]} tới check-host.net...` })
  const created = await requestJSON(requestURL, signal, 20_000)
  if (Number(created.ok) !== 1) throw new Error('check-host.net không nhận yêu cầu kiểm tra')
  const requestId = text(created.request_id)
  if (!requestId) throw new Error('check-host.net không trả về mã yêu cầu')
  const permanentLink = safeReportLink(created.permanent_link)
  const nodeEntries = Object.entries(asRecord(created.nodes) ?? {})
  if (!nodeEntries.length) throw new Error('check-host.net không trả về node kiểm tra')
  const metas = nodeEntries.map(([id, value]) => parseNodeMeta(id, value))
  const liveResult = (rawResults: Record<string, unknown>): Record<string, unknown> => ({
    mode,
    permanentLink,
    nodes: metas.map((meta) => ({
      ...meta,
      ...parseCheckHostNodeResult(mode, rawResults[meta.id]),
    })),
  })
  onProgress?.({
    text: `Đã gửi yêu cầu tới ${metas.length} node · đang chờ kết quả...`,
    completed: 0,
    total: metas.length,
    checkHostResult: liveResult({}),
  })

  let rawResults: Record<string, unknown> = {}
  let pending = metas.length
  for (let attempt = 0; attempt < 30; attempt++) {
    await sleep(1_500, signal)
    rawResults = await requestJSON(`https://check-host.net/check-result/${encodeURIComponent(requestId)}`, signal, 15_000)
    pending = metas.filter((node) => rawResults[node.id] === null || rawResults[node.id] === undefined).length
    onProgress?.({
      text: pending
        ? `Đang chờ kết quả: còn ${pending}/${metas.length} node...`
        : `Đã nhận đủ kết quả từ ${metas.length} node.`,
      completed: metas.length - pending,
      total: metas.length,
      checkHostResult: liveResult(rawResults),
    })
    if (!pending) break
  }

  const nodes: CheckHostNodeResult[] = metas.map((meta) => ({
    ...meta,
    ...parseCheckHostNodeResult(mode, rawResults[meta.id]),
  }))
  const okCount = nodes.filter((node) => node.state === 'ok').length
  const warnCount = nodes.filter((node) => node.state === 'warn').length
  const failedCount = nodes.filter((node) => node.state === 'fail').length
  const pendingCount = nodes.filter((node) => node.state === 'pending').length
  const latencies = nodes.flatMap((node) => node.latencyMs === undefined ? [] : [node.latencyMs])
  const result: Record<string, unknown> = {
    success: true,
    action: 'check_host',
    mode,
    modeLabel: checkHostModeLabels[mode],
    host: target.display,
    region,
    regionLabel: checkHostRegionLabels[region],
    requestId,
    permanentLink,
    nodeCount: nodes.length,
    okCount,
    warnCount,
    failedCount,
    pendingCount,
    minLatencyMs: latencies.length ? Math.min(...latencies) : undefined,
    avgLatencyMs: latencies.length ? round(average(latencies)) : undefined,
    maxLatencyMs: latencies.length ? Math.max(...latencies) : undefined,
    durationMs: round(performance.now() - started),
    nodes,
    note: 'Kết quả do các node của check-host.net thực hiện từ nhiều quốc gia, không phải từ máy hoặc mạng hiện tại. ' +
      'Ping dùng ICMP; HTTP/TCP/UDP phụ thuộc node và tuyến mạng quốc tế.',
  }
  result.text = formatCheckHostText(result)
  return result
}
