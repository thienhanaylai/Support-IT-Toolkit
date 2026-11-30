export type PortalAutofillOptions = {
  template: boolean
  vmName: boolean
  resources: boolean
  disk: boolean
  deployment: boolean
  cloneFull: boolean
}

/**
 * Template is opt-in because choosing another OS rerenders the whole form.
 * Khu vực is intentionally not part of autofill: it is only compared.
 */
export const defaultPortalAutofillOptions: PortalAutofillOptions = {
  template: false,
  vmName: true,
  resources: true,
  disk: true,
  deployment: true,
  cloneFull: true,
}

export function normalizePortalAutofillOptions(value: unknown): PortalAutofillOptions {
  const saved = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<PortalAutofillOptions>
    : {}
  const flag = (key: keyof PortalAutofillOptions) =>
    typeof saved[key] === 'boolean' ? saved[key] as boolean : defaultPortalAutofillOptions[key]
  return {
    template: flag('template'),
    vmName: flag('vmName'),
    resources: flag('resources'),
    disk: flag('disk'),
    deployment: flag('deployment'),
    cloneFull: flag('cloneFull'),
  }
}
