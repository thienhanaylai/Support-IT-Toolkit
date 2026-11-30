import type { CheckProgress } from '../progress'
import { isIPAddress } from './dns-lookup'
import { abortError, withTimeout } from './timeout'

export const ipGeolocationEndpoint = 'https://api.ipgeolocation.io/v3/ipgeo'

type JsonRecord = Record<string, unknown>

function record(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {}
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function boolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

export function parseIPGeolocationTarget(input: string): string {
  const value = input.trim().replace(/^\[|\]$/g, '')
  if (!isIPAddress(value)) {
    throw new Error('IP Info chỉ hỗ trợ địa chỉ IPv4 hoặc IPv6 hợp lệ')
  }
  return value
}

function apiError(status: number, message: string): Error {
  if (status === 401) return new Error('IPGeolocation.io API key không hợp lệ hoặc chưa được kích hoạt')
  if (status === 403) return new Error('IPGeolocation.io từ chối API key hoặc địa chỉ IP gọi API')
  if (status === 423) return new Error('IPGeolocation.io không hỗ trợ IP riêng, bogon hoặc không định tuyến')
  if (status === 429) return new Error('Đã hết credit IPGeolocation.io. Hãy thử lại sau hoặc kiểm tra gói API')
  return new Error(message || `IPGeolocation.io trả về HTTP ${status}`)
}

export function formatIPGeolocationText(result: JsonRecord): string {
  const location = record(result.location)
  const asn = record(result.asn)
  const network = record(result.network)
  const company = record(result.company)
  const timeZone = record(result.timeZone)
  return [
    `IP Info · ${text(result.ip) || '—'}`,
    `Vị trí: ${[
      text(location.city), text(location.state), text(location.country),
    ].filter(Boolean).join(', ') || '—'}`,
    `Tọa độ: ${text(location.latitude) || '—'}, ${text(location.longitude) || '—'}`,
    `ASN: ${[text(asn.number), text(asn.organization)].filter(Boolean).join(' · ') || '—'}`,
    `Mạng: ${[text(network.route), text(network.connectionType)].filter(Boolean).join(' · ') || '—'}`,
    `Công ty: ${[text(company.name), text(company.type)].filter(Boolean).join(' · ') || '—'}`,
    `Múi giờ: ${[text(timeZone.name), text(timeZone.currentTime)].filter(Boolean).join(' · ') || '—'}`,
  ].join('\n')
}

export async function lookupIPGeolocation(
  input: string,
  apiKeyValue: string,
  timeoutMs: number,
  onProgress?: (event: CheckProgress) => void,
  signal?: AbortSignal,
): Promise<JsonRecord> {
  const ip = parseIPGeolocationTarget(input)
  const apiKey = apiKeyValue.trim()
  if (!apiKey) {
    throw new Error('Chưa cấu hình IPGeolocation.io API key trong Cài đặt')
  }

  const params = new URLSearchParams({
    apiKey,
    ip,
    fields: 'location,network,asn,company,time_zone',
  })
  const scope = withTimeout(timeoutMs, signal)
  onProgress?.({ text: `Đang tra cứu thông tin IP ${ip} từ IPGeolocation.io...` })
  try {
    const response = await fetch(`${ipGeolocationEndpoint}?${params.toString()}`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'follow',
      signal: scope.signal,
      headers: { Accept: 'application/json' },
    })
    let data: JsonRecord = {}
    try {
      data = record(await response.json())
    } catch {}
    if (!response.ok) throw apiError(response.status, text(data.message))

    const returnedIP = text(data.ip)
    if (!returnedIP || !isIPAddress(returnedIP)) {
      throw new Error('IPGeolocation.io trả về dữ liệu không hợp lệ')
    }
    const location = record(data.location)
    const network = record(data.network)
    const asn = record(data.asn)
    const company = record(data.company)
    const timeZone = record(data.time_zone)
    const result: JsonRecord = {
      success: true,
      action: 'ip_info',
      mode: 'ip_info',
      ip: returnedIP,
      location: {
        emoji: text(location.country_emoji),
        continent: text(location.continent_name),
        countryCode: text(location.country_code2),
        country: text(location.country_name),
        state: text(location.state_prov),
        district: text(location.district),
        city: text(location.city),
        zipcode: text(location.zipcode),
        latitude: text(location.latitude),
        longitude: text(location.longitude),
      },
      network: {
        route: text(network.route),
        connectionType: text(network.connection_type),
        isAnycast: boolean(network.is_anycast),
        isCDN: boolean(network.is_cdn),
        cdnProvider: text(network.cdn_provider_name),
      },
      asn: {
        number: text(asn.as_number),
        organization: text(asn.organization),
        country: text(asn.country),
        type: text(asn.type),
        domain: text(asn.domain),
        rir: text(asn.rir),
      },
      company: {
        name: text(company.name),
        type: text(company.type),
        domain: text(company.domain),
      },
      timeZone: {
        name: text(timeZone.name),
        offset: typeof timeZone.offset === 'number' ? timeZone.offset : undefined,
        currentTime: text(timeZone.current_time),
        abbreviation: text(timeZone.current_tz_abbreviation),
        isDST: boolean(timeZone.is_dst),
      },
      provider: 'IPGeolocation.io',
      credits: 1,
    }
    result.text = formatIPGeolocationText(result)
    return result
  } catch (error) {
    const abort = abortError(scope, signal, 'IPGeolocation.io')
    if (abort) throw abort
    throw error
  } finally {
    scope.cleanup()
  }
}
