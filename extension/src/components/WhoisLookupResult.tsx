import { formatWhoisDate } from '../services/network/whois'

function text(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (typeof value === 'number') return String(value)
  return 'Chưa có dữ liệu'
}

function date(value: unknown): string {
  return formatWhoisDate(value) || 'Chưa có dữ liệu'
}

function nameservers(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).map((item) => item.trim())
  }
  if (typeof value === 'string') {
    return value.split(/\r?\n|,|;/).map((item) => item.trim()).filter(Boolean)
  }
  return []
}

function Registrar({ result }: { result: Record<string, unknown> }) {
  const name = text(result.registrarName)
  const en = typeof result.registrarEnUrl === 'string' ? result.registrarEnUrl.trim() : ''
  const vi = typeof result.registrarViUrl === 'string' ? result.registrarViUrl.trim() : ''
  if (!en && !vi) return <>{name}</>
  return (
    <>
      {name}
      <span className="whois-registrar-links">
        {en && <a href={en} target="_blank" rel="noreferrer">EN</a>}
        {vi && <a href={vi} target="_blank" rel="noreferrer">VI</a>}
      </span>
    </>
  )
}

export function WhoisLookupResult({ result }: { result: Record<string, unknown> }) {
  const servers = nameservers(result.dnsServers)
  const existed = result.existed === true
  const status = typeof result.status === 'string' && result.status.trim() ? result.status.trim() : ''
  const reason = typeof result.reason === 'string' ? result.reason.trim() : ''

  if (result.existed === false) {
    return (
      <div className="whois-details is-unregistered">
        <div className="whois-unregistered" role="status">
          Tên miền này chưa được đăng ký.
        </div>
        <dl className="whois-fields">
          <div><dt>Tên miền</dt><dd>{text(result.domain)}</dd></div>
          {result.idnDomain ? <div><dt>IDN</dt><dd>{text(result.idnDomain)}</dd></div> : null}
          <div><dt>Trạng thái</dt><dd>Chưa đăng ký</dd></div>
        </dl>
        <div className="whois-group">
          <strong>GHI CHÚ</strong>
          <p>{reason || 'Tên miền này chưa được đăng ký.'}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="whois-details">
      <div className="whois-dates">
        <div><span>NGÀY ĐĂNG KÝ</span><strong>{date(result.issuedDate)}</strong></div>
        <div><span>NGÀY HẾT HẠN</span><strong>{date(result.expiredDate)}</strong></div>
      </div>
      <dl className="whois-fields">
        <div><dt>Tên miền</dt><dd>{text(result.domain)}</dd></div>
        <div><dt>IDN</dt><dd>{text(result.idnDomain)}</dd></div>
        <div><dt>Nhà đăng ký</dt><dd><Registrar result={result} /></dd></div>
        <div><dt>Chủ thể</dt><dd>{text(result.registrantName)}</dd></div>
        <div><dt>Trạng thái</dt><dd>{status || (existed ? text(result.status) : 'Chưa đăng ký')}</dd></div>
        <div><dt>Hạn gia hạn</dt><dd>{date(result.renewalDeadline)}</dd></div>
        <div>
          <dt>DNSSEC</dt>
          <dd>{result.dnssec === true ? 'Đã bật' : result.dnssec === false ? 'Chưa bật' : 'Chưa có dữ liệu'}</dd>
        </div>
      </dl>
      <div className="whois-group">
        <strong>NAMESERVER</strong>
        {servers.length
          ? <ul className="whois-nameservers">{servers.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul>
          : <p>Chưa có dữ liệu</p>}
      </div>
      {reason && <div className="whois-group"><strong>GHI CHÚ</strong><p>{reason}</p></div>}
    </div>
  )
}
