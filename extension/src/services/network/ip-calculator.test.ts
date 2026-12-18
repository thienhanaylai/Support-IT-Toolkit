import { describe, expect, it } from 'vitest'
import { calculateIPv4Subnet, formatIPv4SubnetCalculation } from './ip-calculator'

describe('IPv4 subnet calculator', () => {
  it('calculates a common private /24 network', () => {
    expect(calculateIPv4Subnet('192.168.1.10/24')).toEqual({
      address: '192.168.1.10',
      prefix: 24,
      network: '192.168.1.0',
      broadcast: '192.168.1.255',
      subnetMask: '255.255.255.0',
      wildcardMask: '0.0.0.255',
      firstHost: '192.168.1.1',
      lastHost: '192.168.1.254',
      totalAddresses: 256,
      usableHosts: 254,
      addressClass: 'C',
      scope: 'Private',
    })
    expect(formatIPv4SubnetCalculation(calculateIPv4Subnet('192.168.1.10/24')))
      .toContain('Host khả dụng: 254')
  })

  it('accepts a dotted subnet mask and computes /31 and /32 host ranges', () => {
    expect(calculateIPv4Subnet('10.0.0.4/255.255.255.252').prefix).toBe(30)
    expect(calculateIPv4Subnet('10.0.0.4/31')).toMatchObject({
      network: '10.0.0.4', broadcast: '10.0.0.5',
      firstHost: '10.0.0.4', lastHost: '10.0.0.5', usableHosts: 2,
    })
    expect(calculateIPv4Subnet('8.8.8.8/32')).toMatchObject({
      firstHost: '8.8.8.8', lastHost: '8.8.8.8', usableHosts: 1,
    })
  })

  it('validates IPv4 addresses, CIDR prefix and contiguous masks', () => {
    expect(() => calculateIPv4Subnet('256.1.1.1/24')).toThrow('IPv4 hợp lệ')
    expect(() => calculateIPv4Subnet('192.168.1.1/33')).toThrow('CIDR')
    expect(() => calculateIPv4Subnet('192.168.1.1/255.0.255.0')).toThrow('không liên tục')
    expect(() => calculateIPv4Subnet('example.com')).toThrow('IPv4/CIDR')
  })
})
