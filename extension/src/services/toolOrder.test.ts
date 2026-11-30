import { describe, expect, it } from 'vitest'
import { defaultToolOrder, normalizeToolOrder } from './toolOrder'

describe('tool button order', () => {
  it('keeps a valid saved order', () => {
    expect(normalizeToolOrder(['whois', 'dns', 'ping', 'http', 'tcp', 'udp', 'ip_info']))
      .toEqual(['whois', 'dns', 'ping', 'http', 'tcp', 'udp', 'ip_info'])
  })

  it('drops duplicates and unknown ids, then appends missing buttons', () => {
    expect(normalizeToolOrder(['whois', 'whois', 'unknown', 'http']))
      .toEqual(['whois', 'http', 'ping', 'tcp', 'udp', 'dns', 'ip_info'])
  })

  it('falls back to the default order for invalid input', () => {
    expect(normalizeToolOrder(undefined)).toEqual(defaultToolOrder)
    expect(normalizeToolOrder('whois')).toEqual(defaultToolOrder)
  })
})
