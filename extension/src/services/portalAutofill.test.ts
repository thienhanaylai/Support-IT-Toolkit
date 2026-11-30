import { describe, expect, it } from 'vitest'
import {
  defaultPortalAutofillOptions,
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
    })
    expect(normalizePortalAutofillOptions([])).toEqual(defaultPortalAutofillOptions)
  })
})
