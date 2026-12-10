// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import type { PortalVmConfig } from './portalVmConfig'
import { compareServiceAndVm, extractVmResourcesFromDOM } from './vmResourceCompare'

const service: PortalVmConfig = {
  cpu: 6,
  ramGB: 16,
  internetMbps: 200,
  diskGB: 50,
  diskType: 'NVME_STORAGE',
  os: 'CentOS 7.5 (64-bit)',
  osId: 'os-centos',
  siteProvider: 'HCM',
  siteProviderId: 'site-hcm',
  serviceType: 'Smart Cloud Server',
  serviceTypeId: 'SMART_CLOUD_SERVER',
  ownerName: 'Nguyen Ba Duc',
  serviceCode: '20.7818.4231',
}

function vmPage(options: { os?: string; serviceCode?: string; cpu?: string } = {}) {
  window.history.replaceState({}, '', '/computing-manager/manager/computing/computing_detail.xhtml?id=20.26832.6067')
  document.body.innerHTML = `<form id="frmMain"><div class="card">
    <div class="mb-1"><span>Thông tin</span></div>
    <div class="ui-g-12">Tên VM: <span class="FontBold">nguyenbaduc-new2-${options.serviceCode ?? '20.7818.4231'}-20.26832.6067</span></div>
    <div class="ui-g-12"><div class="mb-1"><span>Dịch vụ</span></div>
      <a class="Blue TextUnderline" href="https://portal.longvan.vn/cloud-service-manager/manager/cloud-service-detail.xhtml?id=${options.serviceCode ?? '20.7818.4231'}">#${options.serviceCode ?? '20.7818.4231'}</a>
    </div>
    <div class="ui-g-12">CPU: <span style="font-weight: bold">${options.cpu ?? '6'} core</span> (Core per Socket: 3, Socket: 2)</div>
    <div class="ui-g-12">RAM: <span style="font-weight: bold">16384 MB</span></div>
    <div class="ui-g-12"><span class="FontBold">DISK1 : </span><span style="font-weight: bold">50 GB</span><br>
      <a class="TextUnderline Blue">vSAN-P25</a></div>
    <div class="ui-g-12">OS: <span class="FontBold">${options.os ?? 'Microsoft Windows Server 2016 or later (64-bit)'}</span></div>
    <div class="ui-g-12">Template:<a class="TextUnderline Blue">Windows Server 2016 Standard (64-bit)</a></div>
    <table><thead><tr><th>Bandwidth</th></tr></thead><tbody><tr><td><span>Size : 200 Mb/s</span></td></tr></tbody></table>
  </div></form>`
}

describe('VM resource comparison', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('reads CPU, RAM, bandwidth, disks, OS and service code from the detail page', () => {
    vmPage()
    const actual = extractVmResourcesFromDOM()
    expect(actual).toMatchObject({
      cpuCores: 6,
      ramMB: 16384,
      internetMbps: 200,
      nicCount: 1,
      os: 'Microsoft Windows Server 2016 or later (64-bit)',
      template: 'Windows Server 2016 Standard (64-bit)',
      vmName: 'nguyenbaduc-new2-20.7818.4231-20.26832.6067',
      serviceCode: '20.7818.4231',
      serviceCodes: expect.arrayContaining(['20.7818.4231']),
    })
    expect(actual?.disks).toEqual([{ name: 'DISK1', sizeGB: 50, pool: 'vSAN-P25' }])
  })

  it('flags only the fields that differ from the copied service package', () => {
    vmPage()
    const actual = extractVmResourcesFromDOM()!
    const comparison = compareServiceAndVm(service, actual)
    expect(comparison.serviceCodeFound).toBe(true)
    expect(comparison.rows.filter(row => row.state === 'match').map(row => row.key))
      .toEqual(['cpu', 'ram', 'internet', 'disk'])
    expect(comparison.rows.find(row => row.key === 'os')).toMatchObject({
      state: 'mismatch',
      expected: 'CentOS 7.5 (64-bit)',
      actual: 'Microsoft Windows Server 2016 or later (64-bit)',
    })
    expect(comparison.mismatchCount).toBe(1)
  })

  it('matches Windows builds in different display formats', () => {
    vmPage({ os: 'Windows Server 2016 Standard (64-bit)' })
    const comparison = compareServiceAndVm(
      { ...service, os: 'Microsoft Windows Server 2016 (64-bit)' },
      extractVmResourcesFromDOM()!,
    )
    expect(comparison.rows.find(row => row.key === 'os')?.state).toBe('match')
  })

  it('uses the exact Template line when the generic OS line only says 2016 or later', () => {
    vmPage({ os: 'Microsoft Windows Server 2016 or later (64-bit)' })
    document.querySelector('#frmMain')!.insertAdjacentHTML('beforeend',
      '<div class="ui-g-12">Template:<a class="TextUnderline Blue">Windows Server 2022 Standard (64-bit)</a></div>')
    const comparison = compareServiceAndVm(
      { ...service, os: 'Windows Server 2022 Standard (64-bit)' },
      extractVmResourcesFromDOM()!,
    )
    expect(comparison.rows.find(row => row.key === 'os')?.state).toBe('match')
  })

  it('compares the full service code from the Dịch vụ panel, including its suffix', () => {
    const code = '20.291753.5321-1_10.19363696'
    vmPage({ serviceCode: code })
    const actual = extractVmResourcesFromDOM()!
    expect(actual.serviceCode).toBe(code)
    const comparison = compareServiceAndVm({ ...service, serviceCode: code }, actual)
    expect(comparison.serviceCodeFound).toBe(true)
    expect(comparison.actualServiceCode).toBe(code)
  })

  it('warns when the copied service code is not present on the VM', () => {
    vmPage({ serviceCode: '20.9999.1111' })
    const comparison = compareServiceAndVm(service, extractVmResourcesFromDOM()!)
    expect(comparison.serviceCodeFound).toBe(false)
  })

  it('reports a CPU mismatch and a different service code', () => {
    vmPage({ cpu: '4', serviceCode: '20.9999.1111' })
    const comparison = compareServiceAndVm(service, extractVmResourcesFromDOM()!)
    expect(comparison.rows.find(row => row.key === 'cpu')).toMatchObject({
      expected: '6 Core',
      actual: '4 Core',
      state: 'mismatch',
    })
    expect(comparison.mismatchCount).toBe(2)
  })
})
