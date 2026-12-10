import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatWhoisDate, formatWhoisText, lookupWhois, normalizeWhois, parseWhoisDomain, whoisApiEndpoint, whoisDomainInfoMutation,
} from './whois'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('WHOIS API client', () => {
  it('accepts domains, URLs and trailing dots but rejects IPs', () => {
    expect(parseWhoisDomain('example.com')).toBe('example.com')
    expect(parseWhoisDomain('  Example.COM.  ')).toBe('example.com')
    expect(parseWhoisDomain('https://sub.example.com/path?x=1')).toBe('sub.example.com')
    expect(() => parseWhoisDomain('8.8.8.8')).toThrow('tên miền')
    expect(() => parseWhoisDomain('[::1]')).toThrow('tên miền')
    expect(() => parseWhoisDomain('')).toThrow('tên miền')
  })

  it('decodes the embedded endpoint', () => {
    expect(whoisApiEndpoint()).toMatch(/^https:\/\/.+/)
  })

  it('formats domain dates as DD/MM/YYYY', () => {
    expect(formatWhoisDate('2015-12-24T17:00:00.000+00:00')).toBe('24/12/2015')
    expect(formatWhoisDate('2020-01-01')).toBe('01/01/2020')
    expect(formatWhoisDate('1371611411000')).toBe('19/06/2013')
    expect(formatWhoisDate(1908057600000)).toBe('19/06/2030')
    expect(formatWhoisDate('')).toBe('')
    expect(formatWhoisDate(null)).toBe('')
  })

  it('posts the mutation and normalizes the GraphQL response', async () => {
    const fetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          getDomainInfo: {
            domainName: 'example.com',
            idnDomainName: '',
            existed: true,
            issuedDate: '2020-01-01',
            expiredDate: '2027-01-01',
            renewalDeadline: '2026-12-01',
            registrarName: 'Example Registrar',
            registrarEnUrl: 'https://registrar.example/en',
            registrarViUrl: 'https://registrar.example/vi',
            registrantName: 'Example Owner',
            status: 'active',
            dnssec: true,
            dns: ['ns1.example.com', 'ns2.example.com'],
            reason: '',
            __typename: 'DomainInfo',
          },
        },
      }),
    }))
    vi.stubGlobal('fetch', fetch)

    const result = await lookupWhois('example.com', 3000)
    const [url, init] = fetch.mock.calls[0]
    expect(String(url)).toBe(whoisApiEndpoint())
    expect(init?.method).toBe('POST')
    const body = JSON.parse(String(init?.body))
    expect(body.query).toBe(whoisDomainInfoMutation)
    expect(body.variables).toEqual({ domainName: 'example.com' })
    expect(result).toMatchObject({
      domain: 'example.com',
      existed: true,
      registrarName: 'Example Registrar',
      dnssec: true,
      dnsServers: ['ns1.example.com', 'ns2.example.com'],
      provider: 'WHOIS API',
    })
    expect(formatWhoisText(result)).toContain('Example Registrar')
  })

  it('reports unregistered domains', () => {
    const result = normalizeWhois('example.com', { domainName: 'example.com', existed: false, reason: 'not found' })
    expect(result.existed).toBe(false)
    expect(result.reason).toBe('not found')
  })

  it('treats a null getDomainInfo as an unregistered domain instead of an error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        data: { getDomainInfo: null },
        errors: [{
          message: 'Exception while fetching data (/getDomainInfo) : Object required to be not null',
          path: ['getDomainInfo'],
        }],
      }),
    })))

    const result = await lookupWhois('thekingdesign.com', 3000)
    expect(result).toMatchObject({
      success: true,
      action: 'whois',
      domain: 'thekingdesign.com',
      existed: false,
      reason: 'Tên miền này chưa được đăng ký.',
    })
    expect(result.text).toContain('Chưa đăng ký')
  })

  it('treats a missing getDomainInfo without errors as an unregistered domain', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true, status: 200, json: async () => ({ data: { getDomainInfo: null } }),
    })))

    const result = await lookupWhois('chuatontai.com', 3000)
    expect(result.existed).toBe(false)
    expect(result.reason).toBe('Tên miền này chưa được đăng ký.')
  })

  it('still surfaces real GraphQL errors when domain data is missing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ data: null, errors: [{ message: 'Gateway timeout' }] }),
    })))
    await expect(lookupWhois('example.com', 3000)).rejects.toThrow('Gateway timeout')
  })

  it('normalizes array status and string DNSSEC values returned by the gateway', () => {
    const result = normalizeWhois('longvan.vn', {
      domainName: 'longvan.vn',
      existed: true,
      status: ['clientTransferProhibited'],
      dnssec: 'unsigned',
      dns: ['dns1.longvan.vn', 'dns2.longvan.vn'],
    })
    expect(result.status).toBe('clientTransferProhibited')
    expect(result.dnssec).toBe(false)
    expect(result.dnsServers).toEqual(['dns1.longvan.vn', 'dns2.longvan.vn'])
  })

  it('surfaces GraphQL and HTTP errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true, status: 200, json: async () => ({ errors: [{ message: 'domainName is required' }] }),
    })))
    await expect(lookupWhois('example.com', 3000)).rejects.toThrow('domainName is required')

    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false, status: 503, json: async () => ({}),
    })))
    await expect(lookupWhois('example.com', 3000)).rejects.toThrow('503')
  })
})
