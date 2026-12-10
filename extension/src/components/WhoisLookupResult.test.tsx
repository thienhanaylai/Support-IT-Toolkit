import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { WhoisLookupResult } from './WhoisLookupResult'
import { Result } from './Result'

const result = {
  domain: 'example.com',
  idnDomain: '',
  existed: true,
  issuedDate: '2020-01-01T17:00:00.000+00:00',
  expiredDate: '2027-01-01T17:00:00.000+00:00',
  renewalDeadline: '2026-12-01T17:00:00.000+00:00',
  registrarName: 'Example Registrar',
  registrarEnUrl: 'https://registrar.example/en',
  registrantName: 'Example Owner',
  status: 'active',
  dnssec: true,
  dnsServers: ['ns1.example.com', 'ns2.example.com'],
}

describe('Whois result', () => {
  it('renders registrar, dates, status, DNSSEC and nameservers', () => {
    const html = renderToStaticMarkup(createElement(WhoisLookupResult, { result }))
    expect(html).toContain('Example Registrar')
    expect(html).toContain('https://registrar.example/en')
    expect(html).toContain('01/01/2020')
    expect(html).toContain('01/01/2027')
    expect(html).toContain('01/12/2026')
    expect(html).not.toContain('T17:00')
    expect(html).toContain('active')
    expect(html).toContain('Đã bật')
    expect(html).toContain('ns1.example.com')
    expect(html).not.toContain('<pre>')
  })

  it('marks an unregistered domain clearly', () => {
    const html = renderToStaticMarkup(createElement(WhoisLookupResult, {
      result: { ...result, existed: false, expiredDate: '', reason: 'not found' },
    }))
    expect(html).toContain('chưa được đăng ký')
    expect(html).toContain('not found')
    expect(html).toContain('Chưa đăng ký')
    // The empty date and registrar rows must not be rendered for a free domain.
    expect(html).not.toContain('NGÀY ĐĂNG KÝ')
    expect(html).not.toContain('Nhà đăng ký')
    expect(html).not.toContain('NAMESERVER')
  })

  it('formats millisecond timestamps returned by the API', () => {
    const html = renderToStaticMarkup(createElement(WhoisLookupResult, {
      result: {
        ...result,
        issuedDate: '1371611411000',
        expiredDate: '1908057600000',
      },
    }))
    expect(html).toContain('19/06/2013')
    expect(html).toContain('19/06/2030')
    expect(html).not.toContain('1371611411000')
    expect(html).not.toContain('1908057600000')
  })

  it('shows the queried domain beside Whois and hides the redundant source lines', () => {
    const html = renderToStaticMarkup(createElement(Result, {
      record: {
        id: 'whois-1',
        at: '2026-11-30T13:40:21Z',
        tool: 'Whois',
        target: 'longvan.net',
        source: 'WHOIS API redundant source',
        status: 'ok',
        result,
      },
    }))
    expect(html).toContain('<strong>Whois</strong>')
    expect(html).toContain('class="result-heading-target">longvan.net</span>')
    expect(html).not.toContain('class="result-target"')
    expect(html).not.toContain('WHOIS API redundant source')
  })
})
