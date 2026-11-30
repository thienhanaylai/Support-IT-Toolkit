import type { ReactNode } from 'react'

type JsonRecord = Record<string, unknown>

function record(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {}
}

function rawText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function display(value: unknown): string {
  return rawText(value) || '—'
}

function timezoneOffset(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  const sign = value >= 0 ? '+' : '-'
  const absolute = Math.abs(value)
  const hours = Math.floor(absolute)
  const minutes = Math.round((absolute - hours) * 60)
  return `GMT${sign}${String(hours).padStart(2, '0')}${String(minutes).padStart(2, '0')}`
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <tr><th>{label}</th><td>{children}</td></tr>
}

export function IPInfoResult({ result }: { result: JsonRecord }) {
  const location = record(result.location)
  const network = record(result.network)
  const asn = record(result.asn)
  const company = record(result.company)
  const timeZone = record(result.timeZone)
  const ip = display(result.ip)
  const route = rawText(network.route)
  const asnOrganization = rawText(asn.organization) || rawText(company.name)
  const offset = timezoneOffset(timeZone.offset)
  return (
    <div className="ip-info-result">
      <div className="ip-info-title">IPGeolocation.io <span>API v3</span></div>
      <div className="ip-info-table-wrap">
        <table className="ip-info-table">
          <tbody>
            <Row label="Địa chỉ IP"><strong>{ip}</strong></Row>
            <Row label="Host name">{ip}</Row>
            <Row label="IP range">{route || '—'}{route && <em>CIDR</em>}</Row>
            <Row label="ASN">{display(asn.number)}</Row>
            <Row label="ISP / Org">{asnOrganization || '—'}</Row>
            <Row label="Quốc gia">
              <span className="ip-info-country">
                <span aria-hidden="true">{rawText(location.emoji) || '🌐'}</span>
                <strong>{display(location.country)}</strong>
                {rawText(location.countryCode) && ` (${rawText(location.countryCode)})`}
              </span>
            </Row>
            <Row label="Khu vực">{display(location.state)}</Row>
            <Row label="Thành phố">{display(location.city)}</Row>
            <Row label="Múi giờ">
              {[rawText(timeZone.name), offset].filter(Boolean).join(', ') || '—'}
            </Row>
            <Row label="Giờ địa phương">{display(timeZone.currentTime)}</Row>
            <Row label="Mã bưu chính">{display(location.zipcode)}</Row>
          </tbody>
        </table>
      </div>
    </div>
  )
}
