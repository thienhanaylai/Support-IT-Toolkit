import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CheckHostResult } from '../../components/CheckHostResult'
import {
  buildCheckHostConnectionTarget, checkHost, formatCheckHostText, parseCheckHostNodeResult,
  parseCheckHostCCDNS, parseCheckHostTarget, safeCheckHostNodeCount,
} from './check-host'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Check-Host API client', () => {
  it('normalizes domain, IPv6 and connection targets', () => {
    expect(safeCheckHostNodeCount(undefined)).toBe(50)
    expect(safeCheckHostNodeCount(100)).toBe(50)
    expect(parseCheckHostTarget('ping', 'https://example.com/path')).toMatchObject({
      host: 'example.com',
      display: 'example.com',
    })
    expect(() => parseCheckHostTarget('dns', '2001:4860:4860::8888'))
      .toThrow('Record chỉ nhận tên miền')
    expect(parseCheckHostTarget('dns', '_sip._tcp.example.com')).toMatchObject({
      host: '_sip._tcp.example.com',
      display: '_sip._tcp.example.com',
    })
    expect(parseCheckHostTarget('tcp', 'example.com:443')).toMatchObject({
      host: 'example.com',
      port: 443,
      display: 'example.com:443',
    })
    expect(() => parseCheckHostTarget('udp', '8.8.8.8')).toThrow('UDP cần cổng')
    expect(buildCheckHostConnectionTarget('tcp', 'example.com', 443)).toBe('example.com:443')
    expect(buildCheckHostConnectionTarget('udp', '2001:4860:4860::8888', 53))
      .toBe('[2001:4860:4860::8888]:53')
    expect(() => buildCheckHostConnectionTarget('tcp', 'example.com', 0))
      .toThrow('Cổng TCP phải là số từ 1 đến 65535')
  })

  it('normalizes HTTP, TCP, UDP and DNS node responses', () => {
    expect(parseCheckHostNodeResult('http', [[1, 0.13, 'OK', '200', '93.184.216.34']])).toEqual({
      state: 'ok',
      latencyMs: 130,
      address: '93.184.216.34',
      statusCode: 200,
      statusText: 'OK',
      message: '200 OK',
    })
    expect(parseCheckHostNodeResult('tcp', [{ time: 0.03, address: '93.184.216.34' }])).toEqual({
      state: 'ok',
      latencyMs: 30,
      address: '93.184.216.34',
      message: 'Kết nối thành công',
    })
    expect(parseCheckHostNodeResult('udp', [{ address: '8.8.8.8', timeout: 1 }])).toEqual({
      state: 'ok',
      address: '8.8.8.8',
      message: 'Mở hoặc được lọc',
    })
    expect(parseCheckHostNodeResult('dns', [{
      A: ['93.184.216.34'],
      AAAA: ['2606:2800:220:1:248:1893:25c8:1946'],
      TTL: 300,
    }])).toEqual({
      state: 'ok',
      records: ['A 93.184.216.34', 'AAAA 2606:2800:220:1:248:1893:25c8:1946'],
      ttl: 300,
      message: '2 bản ghi · TTL 300',
    })
  })

  it('normalizes check-host.cc domain record field names', () => {
    expect(parseCheckHostCCDNS({
      checks: { status: 1, errortext: '', data: [{ ttl: 3600, ns: 'ns1.example.com' }] },
    }, 'NS')).toMatchObject({
      state: 'ok',
      records: ['NS ns1.example.com'],
      ttl: 3600,
    })
    expect(parseCheckHostCCDNS({
      checks: { status: 1, errortext: '', data: [{ ttl: 300, domain: 'example.com' }] },
    }, 'CNAME')).toMatchObject({
      state: 'ok',
      records: ['CNAME example.com'],
      ttl: 300,
    })
    expect(parseCheckHostCCDNS({
      checks: {
        status: 1,
        errortext: '',
        data: [{
          ttl: 60,
          primary: 'ns1.example.com',
          admin: 'hostmaster.example.com',
          serial: 2026113001,
          refresh: 900,
          retry: 900,
          expiration: 1800,
          minimum: 60,
        }],
      },
    }, 'SOA')).toMatchObject({
      state: 'ok',
      records: ['SOA ns1.example.com hostmaster.example.com 2026113001 900 900 1800 60'],
      ttl: 60,
    })
    // Real TXT responses use one object with { ttl, data }.
    expect(parseCheckHostCCDNS({
      checks: {
        status: 1,
        errortext: '',
        data: { ttl: 3600, data: 'google-site-verification=_MY4bSear1dunSivAiCKGcR36qoKWDWXvclCQFBTup8' },
      },
    }, 'TXT')).toEqual({
      state: 'ok',
      records: ['TXT google-site-verification=_MY4bSear1dunSivAiCKGcR36qoKWDWXvclCQFBTup8'],
      ttl: 3600,
      message: '1 bản ghi · TTL thấp nhất 3600',
    })
    expect(parseCheckHostCCDNS({
      checks: {
        status: 1,
        errortext: '',
        data: {
          ttl: 1713,
          primary: 'garret.ns.cloudflare.com',
          admin: 'dns.cloudflare.com',
          serial: 2420816329,
          refresh: 10000,
          retry: 2400,
          expiration: 604800,
          minimum: 1800,
        },
      },
    }, 'SOA')).toMatchObject({
      state: 'ok',
      records: ['SOA garret.ns.cloudflare.com dns.cloudflare.com 2420816329 10000 2400 604800 1800'],
      ttl: 1713,
    })
  })

  it('starts a multi-node ping, polls results and summarizes each node', async () => {
    vi.useFakeTimers()
    const fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: 1,
          request_id: 'request-1',
          permanent_link: 'https://check-host.net/check-report/request-1',
          nodes: {
            'vn1.node.check-host.net': ['vn', 'Vietnam', 'Ho Chi Minh City', '203.0.113.1', 'AS64500'],
            'sg1.node.check-host.net': ['sg', 'Singapore', 'Singapore', '203.0.113.2', 'AS64501'],
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          'vn1.node.check-host.net': [[
            ['OK', 0.012, '93.184.216.34'],
            ['OK', 0.014],
            ['TIMEOUT', 3.001],
            ['OK', 0.013],
          ]],
          'sg1.node.check-host.net': [[
            ['OK', 0.021, '93.184.216.34'],
            ['OK', 0.020],
            ['OK', 0.022],
            ['OK', 0.021],
          ]],
        }),
      })
    vi.stubGlobal('fetch', fetch)

    const onProgress = vi.fn()
    const pending = checkHost('example.com', 'ping', 2, 'all', onProgress)
    await vi.advanceTimersByTimeAsync(1_500)
    const result = await pending

    expect(String(fetch.mock.calls[0][0])).toContain('/check-ping?')
    expect(String(fetch.mock.calls[0][0])).toContain('host=example.com')
    expect(String(fetch.mock.calls[0][0])).toContain('max_nodes=2')
    expect(String(fetch.mock.calls[1][0])).toContain('/check-result/request-1')
    expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({
      completed: 0,
      total: 2,
      checkHostResult: expect.objectContaining({
        mode: 'ping',
        nodes: expect.arrayContaining([
          expect.objectContaining({ countryCode: 'vn', state: 'pending' }),
          expect.objectContaining({ countryCode: 'sg', state: 'pending' }),
        ]),
      }),
    }))
    expect(onProgress).toHaveBeenLastCalledWith(expect.objectContaining({
      completed: 2,
      total: 2,
      checkHostResult: expect.objectContaining({
        nodes: expect.arrayContaining([
          expect.objectContaining({ countryCode: 'vn', state: 'warn' }),
          expect.objectContaining({ countryCode: 'sg', state: 'ok' }),
        ]),
      }),
    }))
    expect(result).toMatchObject({
      mode: 'ping',
      nodeCount: 2,
      okCount: 1,
      warnCount: 1,
      failedCount: 0,
      pendingCount: 0,
      minLatencyMs: 13,
      maxLatencyMs: 21,
    })
    expect(result.nodes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        countryCode: 'vn',
        state: 'warn',
        latencyMs: 13,
        minLatencyMs: 12,
        avgLatencyMs: 13,
        maxLatencyMs: 14,
        sent: 4,
        received: 3,
        loss: 25,
        message: '3/4 phản hồi · mất 25%',
      }),
      expect.objectContaining({
        countryCode: 'sg',
        state: 'ok',
        latencyMs: 21,
      }),
    ]))
    expect(formatCheckHostText(result)).toContain('Vietnam · Ho Chi Minh City')
    expect(formatCheckHostText(result)).toContain('https://check-host.net/check-report/request-1')
  })

  it('checks a domain record through one nearby check-host.cc node', async () => {
    vi.useFakeTimers()
    const locations = [
      {
        continent: 'AS', country: 'India', countryCode: 'IN', city: 'Mumbai',
        asn: 'AS64500', hostname: 'in.example', locationname: 'IN-BOM-Test',
      },
      {
        continent: 'AS', country: 'Singapore', countryCode: 'SG', city: 'Singapore',
        asn: 'AS64501', hostname: 'sg.example', locationname: 'SG-SIN-Test',
      },
      {
        continent: 'EU', country: 'Germany', countryCode: 'DE', city: 'Frankfurt',
        asn: 'AS64502', hostname: 'de.example', locationname: 'DE-FRA-Test',
      },
    ]
    const fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, locationlist: locations }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          status: 200,
          success: true,
          uuid: '11111111-2222-3333-4444-555555555555',
          reportURL: 'https://check-host.cc/report/11111111-2222-3333-4444-555555555555',
          query: 'A',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          status: 200,
          success: true,
          method: 'dns',
          query: 'A',
          data: {
            'SG-SIN-Test': {
              checks: {
                status: 1,
                errortext: '',
                data: [
                  { ttl: 300, address: '93.184.216.34' },
                  { ttl: 120, address: '93.184.216.35' },
                ],
              },
            },
          },
        }),
      })
    vi.stubGlobal('fetch', fetch)

    const onProgress = vi.fn()
    // Record ignores the multi-node values used by Ping/HTTP/TCP/UDP.
    const pending = checkHost('example.com', 'dns', 50, 'america', onProgress, undefined, 'A')
    await vi.advanceTimersByTimeAsync(1_500)
    const result = await pending

    expect(fetch.mock.calls[0][0]).toBe('https://api.check-host.cc/locations')
    expect(fetch.mock.calls[1][0]).toBe('https://api.check-host.cc/dns')
    expect(fetch.mock.calls[1][1]).toEqual(expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        target: 'example.com',
        querymethod: 'A',
        region: ['SG-SIN-Test'],
        timeout: 5000,
      }),
    }))
    expect(String(fetch.mock.calls[2][0])).toContain('/report/11111111-2222-3333-4444-555555555555')
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(result).toMatchObject({
      mode: 'dns',
      modeLabel: 'Record A',
      recordType: 'A',
      nodeCount: 1,
      okCount: 1,
      failedCount: 0,
      pendingCount: 0,
      permanentLink: 'https://check-host.cc/report/11111111-2222-3333-4444-555555555555',
      region: 'single',
      regionLabel: 'Singapore · Singapore',
    })
    expect(result.nodes).toEqual([
      expect.objectContaining({
        id: 'SG-SIN-Test',
        countryCode: 'sg',
        state: 'ok',
        records: ['A 93.184.216.34', 'A 93.184.216.35'],
        ttl: 120,
      }),
    ])
    expect(formatCheckHostText(result)).toContain('Record A')
  })

  it('checks every concrete record type and merges the results for ALL', async () => {
    vi.useFakeTimers()
    const queryByRequest = new Map<string, string>()
    let requestNumber = 0
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/locations')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            locationlist: [{
              continent: 'AS',
              country: 'Singapore',
              countryCode: 'SG',
              city: 'Singapore',
              asn: 'AS64501',
              hostname: 'sg.example',
              locationname: 'SG-SIN-Test',
            }],
          }),
        }
      }
      if (url.endsWith('/dns')) {
        const body = JSON.parse(String(init?.body)) as { querymethod: string }
        requestNumber += 1
        const requestId = `00000000-0000-0000-0000-${String(requestNumber).padStart(12, '0')}`
        queryByRequest.set(requestId, body.querymethod)
        return {
          ok: true,
          json: async () => ({
            status: 200,
            success: true,
            uuid: requestId,
            reportURL: `https://check-host.cc/report/${requestId}`,
          }),
        }
      }
      const requestId = url.split('/').pop() ?? ''
      const query = queryByRequest.get(requestId) ?? ''
      const data = query === 'A'
        ? [{ type: 'A', ttl: 300, address: '203.0.113.10' }]
        : query === 'MX'
          ? [{ type: 'MX', ttl: 600, priority: 10, exchange: 'mail.example.com' }]
          : []
      return {
        ok: true,
        json: async () => ({
          status: 200,
          success: true,
          data: {
            'SG-SIN-Test': {
              checks: { status: 1, errortext: '', data },
            },
          },
        }),
      }
    })
    vi.stubGlobal('fetch', fetch)
    const onProgress = vi.fn()

    const pending = checkHost('example.com', 'dns', 50, 'all', onProgress, undefined, 'ALL')
    await vi.runAllTimersAsync()
    const result = await pending

    const queryMethods = fetch.mock.calls
      .filter(([, init]) => init?.method === 'POST')
      .map(([, init]) => (JSON.parse(String(init?.body)) as { querymethod: string }).querymethod)
    expect(queryMethods).toEqual([
      'A', 'AAAA', 'NS', 'CNAME', 'SOA', 'MX', 'TXT', 'SRV', 'CAA', 'DNSKEY', 'SPF',
    ])
    expect(result).toMatchObject({
      mode: 'dns',
      modeLabel: 'Tất cả bản ghi',
      recordType: 'ALL',
      nodeCount: 1,
      okCount: 1,
      warnCount: 0,
      failedCount: 0,
    })
    expect(result.requestIds).toHaveLength(11)
    expect(result.permanentLinks).toHaveLength(11)
    expect(result.nodes).toEqual([
      expect.objectContaining({
        id: 'SG-SIN-Test',
        state: 'ok',
        ttl: 300,
        records: ['A 203.0.113.10', 'MX 10 mail.example.com'],
      }),
    ])
    expect(onProgress).toHaveBeenLastCalledWith(expect.objectContaining({
      completed: 11,
      total: 11,
    }))
  })

  it('renders Ping results like the Check-Host report table', () => {
    const html = renderToStaticMarkup(createElement(CheckHostResult, {
      result: {
        mode: 'ping',
        permanentLink: 'https://check-host.net/check-report/request-1',
        nodes: [{
          id: 'vn1.node.check-host.net',
          countryCode: 'vn',
          country: 'Vietnam',
          city: 'Ho Chi Minh City',
          ip: '203.0.113.1',
          asn: 'AS64500',
          state: 'warn',
          sent: 4,
          received: 3,
          loss: 25,
          minLatencyMs: 12,
          avgLatencyMs: 13,
          maxLatencyMs: 14,
          latencyMs: 13,
          address: '93.184.216.34',
        }],
      },
    }))
    expect(html).toContain('VỊ TRÍ')
    expect(html).toContain('RTT MIN / AVG / MAX')
    expect(html).toContain('3 / 4')
    expect(html).toContain('12 / 13 / 14 ms')
    expect(html).toContain('93.184.216.34')
    expect(html).not.toContain('Cảnh báo')
  })
})
