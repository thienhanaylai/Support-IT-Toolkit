import { useEffect, useState } from 'react'
import { Check, ShieldCheck } from 'lucide-react'
import { hasAllPermissions, requestAllPermissions } from '../services/permissions'

export function PermissionsCard({ onGranted }: { onGranted?: (granted: boolean) => void } = {}) {
  const [granted, setGranted] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    void hasAllPermissions()
      .then(value => { if (mounted) setGranted(value) })
      .catch(() => { if (mounted) setGranted(false) })
    return () => { mounted = false }
  }, [])

  async function grantAll() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await requestAllPermissions()
      const allowed = await hasAllPermissions()
      setGranted(allowed)
      onGranted?.(allowed)
      if (!allowed) setError('Bạn chưa cấp đủ quyền. Có thể bấm lại hoặc cấp trong phần quyền của trình duyệt.')
    } catch {
      setGranted(false)
      onGranted?.(false)
      setError('Không thể yêu cầu quyền. Hãy thử lại trong trang Cài đặt.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="agent-card permissions-card" aria-labelledby="permissions-title">
      <div className="permissions-heading">
        <span className="permissions-icon"><ShieldCheck size={20} /></span>
        <div>
          <h2 id="permissions-title">Quyền extension cần dùng</h2>
          <p>Cấp một lần ngay khi cài để không phải mở popup xin quyền khi đang kiểm tra.</p>
        </div>
      </div>
      <ul className="permissions-list">
        <li>
          <strong>Portal Long Vân</strong>
          <span><code>https://portal.longvan.vn/*</code> — sao chép/dán cấu hình VM, điền OTP và Tag Element trên Portal.</span>
        </li>
        <li>
          <strong>HTTP/HTTPS và WHOIS</strong>
          <span><code>http://*/*</code>, <code>https://*/*</code> — HTTP Ping tới tên miền bạn nhập và kết nối API WHOIS.</span>
        </li>
        <li>
          <strong>Quyền cài đặt sẵn</strong>
          <span>Lưu cài đặt, thông báo, side panel và menu chuột phải — trình duyệt cấp khi cài extension, không hiện hộp thoại.</span>
        </li>
      </ul>
      {granted ? (
        <p className="success" role="status"><Check size={15} /> Đã cấp đủ quyền. Bạn có thể dùng tất cả công cụ ngay.</p>
      ) : (
        <button type="button" className="portal-access-button" disabled={busy || granted === null} onClick={() => void grantAll()}>
          {busy ? 'Đang yêu cầu...' : 'Cấp tất cả quyền'}
        </button>
      )}
      {error && <p className="options-error" role="alert">{error}</p>}
      <p className="agent-note">
        Có thể xem lại và cấp quyền bất kỳ lúc nào tại <a href="options.html#portal-access" target="_blank" rel="noreferrer">Cài đặt → Quyền truy cập</a>.
      </p>
    </section>
  )
}
