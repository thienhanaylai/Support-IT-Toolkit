import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatIPGeolocationText, ipGeolocationEndpoint, lookupIPGeolocation, parseIPGeolocationTarget,
} from './ip-geolocation'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('IPGeolocation.io client', () => {
  it('accepts public IPv4 and IPv6 but rejects domains', () => {
    expect(parseIPGeolocationTarget('8.8.8.8')).toBe('8.8.8.8')
    expect(parseIPGeolocationTarget('[2001:4860:4860::8888]')).toBe('2001:4860:4860::8888')
    expect(() => parseIPGeolocationTarget('example.com')).toThrow('IPv4 hoặc IPv6')
  })

  it('uses the v3 endpoint and normalizes the free-plan response', async () => {
    const fetch = vi.fn(async (_input: RequestInfo | URL) => ({
      ok: true,
      status: 200,
      json: async () => ({
        ip: '8.8.8.8',
        location: {
          country_emoji: '🇺🇸', continent_name: 'North America', country_code2: 'US',
          country_name: 'United States', state_prov: 'California', city: 'Mountain View',
          latitude: '37.40599', longitude: '-122.07851',
        },
        asn: { as_number: 'AS15169', organization: 'Google LLC', type: 'BUSINESS' },
        time_zone: { name: 'America/Los_Angeles', current_time: '2026-11-30 10:00:00-0800' },
      }),
    }))
    vi.stubGlobal('fetch', fetch)

    const result = await lookupIPGeolocation('8.8.8.8', 'secret-key', 3000)
    const request = new URL(String(fetch.mock.calls[0][0]))
    expect(`${request.origin}${request.pathname}`).toBe(ipGeolocationEndpoint)
    expect(request.searchParams.get('apiKey')).toBe('secret-key')
    expect(request.searchParams.get('ip')).toBe('8.8.8.8')
    expect(result).toMatchObject({
      mode: 'ip_info',
      ip: '8.8.8.8',
      location: { country: 'United States', city: 'Mountain View' },
      asn: { number: 'AS15169', organization: 'Google LLC' },
      credits: 1,
    })
    expect(JSON.stringify(result)).not.toContain('secret-key')
    expect(formatIPGeolocationText(result)).toContain('AS15169')
  })

  it('requires a key and explains authentication and quota errors', async () => {
    await expect(lookupIPGeolocation('8.8.8.8', '', 3000)).rejects.toThrow('Chưa cấu hình')
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false, status: 429, json: async () => ({ message: 'credits exhausted' }),
    })))
    await expect(lookupIPGeolocation('8.8.8.8', 'key', 3000)).rejects.toThrow('hết credit')
  })
})
