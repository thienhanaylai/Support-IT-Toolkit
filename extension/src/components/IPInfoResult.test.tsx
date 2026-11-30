import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { IPInfoResult } from './IPInfoResult'

const result = {
  success: true,
  mode: 'ip_info',
  ip: '8.8.8.8',
  location: {
    emoji: '🇺🇸',
    countryCode: 'US',
    country: 'United States',
    state: 'California',
    city: 'Mountain View',
    zipcode: '94043',
    latitude: '37.4056',
    longitude: '-122.0775',
  },
  network: { route: '8.8.8.0/24' },
  asn: { number: 'AS15169', organization: 'Google LLC' },
  company: { name: 'Google LLC' },
  timeZone: { name: 'America/Los_Angeles', offset: -8, currentTime: '2026-11-30 08:00:00' },
}

describe('IP Info result', () => {
  it('renders a Check-Host style table with location data and no map', () => {
    const html = renderToStaticMarkup(createElement(IPInfoResult, { result }))
    expect(html).toContain('IPGeolocation.io')
    expect(html).toContain('8.8.8.8')
    expect(html).toContain('8.8.8.0/24')
    expect(html).toContain('AS15169')
    expect(html).toContain('Google LLC')
    expect(html).toContain('United States')
    expect(html).toContain('Mountain View')
    expect(html).toContain('GMT-0800')
    expect(html).toContain('2026-11-30 08:00:00')
    expect(html).not.toContain('<iframe')
    expect(html).not.toContain('openstreetmap')
    expect(html).not.toContain('Powered by')
    expect(html).not.toContain('<pre>')
  })
})
