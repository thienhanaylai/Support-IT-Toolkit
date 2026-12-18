import { describe, expect, it } from 'vitest'
import {
  defaultPortalAutofillOptions,
  defaultPortalAutofillOrder,
  normalizePortalAutofillOrder,
  validPortalAutofillOrder,
  normalizePortalAutofillOptions,
} from './portalAutofill'

describe('Portal autofill options', () => {
  it('keeps Template opt-in and every other section enabled by default', () => {
    expect(defaultPortalAutofillOptions).toEqual({
      template: false,
      vmName: true,
      resources: true,
      disk: true,
      deployment: true,
      cloneFull: true,
      order: [...defaultPortalAutofillOrder],
    })
    expect(normalizePortalAutofillOptions(undefined)).toEqual(defaultPortalAutofillOptions)
  })

  it('reads saved flags and ignores malformed values', () => {
    expect(normalizePortalAutofillOptions({
      template: true,
      vmName: false,
      resources: 'no',
      disk: 1,
      deployment: false,
      cloneFull: null,
    })).toEqual({
      template: true,
      vmName: false,
      resources: true,
      disk: true,
      deployment: false,
      cloneFull: true,
      order: [...defaultPortalAutofillOrder],
    })
    expect(normalizePortalAutofillOptions([])).toEqual(defaultPortalAutofillOptions)
  })

  it('allows Name to move and rejects unsafe or corrupt ordering', () => {
    const lastName = ['template', 'deployment', 'resources', 'disk', 'cloneFull', 'vmName'] as const
    expect(validPortalAutofillOrder(lastName)).toBe(true)
    expect(normalizePortalAutofillOrder(lastName)).toEqual(lastName)
    expect(normalizePortalAutofillOrder(['disk', 'resources'])).toEqual(defaultPortalAutofillOrder)
    expect(normalizePortalAutofillOrder(['template', 'vmName', 'vmName'])).toEqual(defaultPortalAutofillOrder)
  })
})
