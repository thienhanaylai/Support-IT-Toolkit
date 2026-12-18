export type IPv4SubnetCalculation = {
  address: string
  prefix: number
  network: string
  broadcast: string
  subnetMask: string
  wildcardMask: string
  firstHost: string
  lastHost: string
  totalAddresses: number
  usableHosts: number
  addressClass: string
  scope: 'Private' | 'Link-local' | 'Public'
}

function ipv4Number(value: string): number {
  const parts = value.split('.')
  if (parts.length !== 4 || parts.some(part => !/^(0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255)) {
    throw new Error('Nhập địa chỉ IPv4 hợp lệ, ví dụ 192.168.1.10/24.')
  }
  return parts.reduce((result, part) => ((result << 8) | Number(part)) >>> 0, 0)
}

function ipv4Text(value: number): string {
  return [24, 16, 8, 0].map(shift => (value >>> shift) & 255).join('.')
}

function parsePrefix(value: string): number {
  if (/^\d{1,2}$/.test(value)) {
    const prefix = Number(value)
    if (prefix >= 0 && prefix <= 32) return prefix
    throw new Error('CIDR prefix phải nằm trong khoảng 0 đến 32.')
  }
  const mask = ipv4Number(value)
  const binary = mask.toString(2).padStart(32, '0')
  if (!/^1*0*$/.test(binary)) throw new Error('Subnet mask không liên tục. Ví dụ: 255.255.255.0.')
  return binary.indexOf('0') < 0 ? 32 : binary.indexOf('0')
}

export function calculateIPv4Subnet(input: string): IPv4SubnetCalculation {
  const value = input.trim()
  const match = value.match(/^(\d{1,3}(?:\.\d{1,3}){3})(?:\s*\/\s*(\d{1,2}|\d{1,3}(?:\.\d{1,3}){3}))?$/)
  if (!match) throw new Error('Nhập IPv4/CIDR hoặc IPv4/subnet mask, ví dụ 192.168.1.10/24.')
  const addressNumber = ipv4Number(match[1])
  const prefix = match[2] ? parsePrefix(match[2]) : 24
  const subnetMaskNumber = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0
  const wildcardNumber = (~subnetMaskNumber) >>> 0
  const networkNumber = (addressNumber & subnetMaskNumber) >>> 0
  const broadcastNumber = (networkNumber | wildcardNumber) >>> 0
  const totalAddresses = 2 ** (32 - prefix)
  const usableHosts = prefix >= 31 ? totalAddresses : Math.max(0, totalAddresses - 2)
  const firstHost = prefix >= 31 ? networkNumber : networkNumber + 1
  const lastHost = prefix >= 31 ? broadcastNumber : broadcastNumber - 1
  const firstOctet = addressNumber >>> 24
  const addressClass = firstOctet < 128 ? 'A' : firstOctet < 192 ? 'B' : firstOctet < 224 ? 'C' : firstOctet < 240 ? 'D (multicast)' : 'E (dự phòng)'
  const privateAddress = (addressNumber >>> 24) === 10 ||
    ((addressNumber >>> 20) === 0xac1) ||
    ((addressNumber >>> 16) === 0xc0a8)
  const linkLocal = (addressNumber >>> 16) === 0xa9fe

  return {
    address: match[1],
    prefix,
    network: ipv4Text(networkNumber),
    broadcast: ipv4Text(broadcastNumber),
    subnetMask: ipv4Text(subnetMaskNumber),
    wildcardMask: ipv4Text(wildcardNumber),
    firstHost: ipv4Text(firstHost),
    lastHost: ipv4Text(lastHost),
    totalAddresses,
    usableHosts,
    addressClass,
    scope: privateAddress ? 'Private' : linkLocal ? 'Link-local' : 'Public',
  }
}

export function formatIPv4SubnetCalculation(result: IPv4SubnetCalculation): string {
  return [
    `IP/CIDR: ${result.address}/${result.prefix}`,
    `Network: ${result.network}`,
    `Subnet mask: ${result.subnetMask}`,
    `Wildcard: ${result.wildcardMask}`,
    `Broadcast: ${result.broadcast}`,
    `Dải host: ${result.firstHost} - ${result.lastHost}`,
    `Số địa chỉ: ${result.totalAddresses}`,
    `Host khả dụng: ${result.usableHosts}`,
    `Lớp mạng: ${result.addressClass}`,
    `Phạm vi: ${result.scope}`,
  ].join('\n')
}
