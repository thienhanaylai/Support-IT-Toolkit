export const defaultPortalAutofillOrder = [
  'template', 'vmName', 'deployment', 'resources', 'disk', 'cloneFull',
] as const
export type PortalAutofillStep = typeof defaultPortalAutofillOrder[number]
const requiredPortalAutofillOrder = defaultPortalAutofillOrder.filter(step => step !== 'vmName')

export type PortalAutofillOptions = {
  template: boolean
  vmName: boolean
  resources: boolean
  disk: boolean
  deployment: boolean
  cloneFull: boolean
  order: PortalAutofillStep[]
}

// PrimeFaces rebuilds resource and clone fields on earlier selections. Preserve
// the required order between those steps; Name may be moved anywhere.
export function validPortalAutofillOrder(order: readonly PortalAutofillStep[]): boolean {
  if (order.length !== defaultPortalAutofillOrder.length || new Set(order).size !== order.length ||
      !order.includes('vmName')) return false
  const fixed = order.filter(step => step !== 'vmName')
  return fixed.every((step, index) => step === requiredPortalAutofillOrder[index])
}

export function normalizePortalAutofillOrder(value: unknown): PortalAutofillStep[] {
  if (!Array.isArray(value)) return [...defaultPortalAutofillOrder]
  const entries = value.filter((step): step is PortalAutofillStep =>
    defaultPortalAutofillOrder.some(id => id === step))
  if (entries.length !== defaultPortalAutofillOrder.length ||
      new Set(entries).size !== defaultPortalAutofillOrder.length ||
      !validPortalAutofillOrder(entries)) return [...defaultPortalAutofillOrder]
  return entries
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
  order: [...defaultPortalAutofillOrder],
}

export function normalizePortalAutofillOptions(value: unknown): PortalAutofillOptions {
  const saved = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<PortalAutofillOptions>
    : {}
  const flag = (key: PortalAutofillStep) =>
    typeof saved[key] === 'boolean' ? saved[key] as boolean : defaultPortalAutofillOptions[key]
  return {
    template: flag('template'),
    vmName: flag('vmName'),
    resources: flag('resources'),
    disk: flag('disk'),
    deployment: flag('deployment'),
    cloneFull: flag('cloneFull'),
    order: normalizePortalAutofillOrder(saved.order),
  }
}
