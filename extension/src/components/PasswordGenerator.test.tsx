// @vitest-environment jsdom
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { passwordOptionsKey, passwordRecentKey } from '../services/passwordGenerator'
import { PasswordGenerator } from './PasswordGenerator'

;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); document.body.innerHTML = '' })

it('keeps every generated password with its creation time and shows history immediately', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const localValues: Record<string, unknown> = {}
  const localSet = vi.fn(async (value: Record<string, unknown>) => { Object.assign(localValues, value) })
  const writeText = vi.fn(async (_value: string) => {})
  vi.stubGlobal('chrome', { storage: {
    session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
    local: { get: vi.fn(async () => localValues), set: localSet },
  } })
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  const root = createRoot(document.getElementById('root')!)
  await act(async () => root.render(<PasswordGenerator />))

  const generate = () => document.querySelector<HTMLButtonElement>('.password-generate')!
  for (let index = 0; index < 6; index++) {
    await act(async () => generate().click())
  }
  await vi.waitFor(() => expect(localValues[passwordRecentKey]).toHaveLength(6))
  const savedHistory = localValues[passwordRecentKey] as Array<{ password: string; createdAt: string }>
  expect(savedHistory).toHaveLength(6)
  expect(savedHistory[0].createdAt)
    .toMatch(/^\d{4}-\d\d-\d\dT/)
  expect(document.querySelectorAll('.password-recent>div')).toHaveLength(6)
  expect(document.querySelector('.password-history-toggle')).toBeNull()
  expect(document.querySelector('.password-recent')?.textContent).toContain('LỊCH SỬ TẠO MẬT KHẨU (6)')
  expect(document.querySelector('.password-recent small')?.textContent).toMatch(/\d{1,2}:\d\d:\d\d/)
  expect(document.querySelector('.password-result code')?.textContent).not.toMatch(/^•+$/)
  expect([...document.querySelectorAll('.password-recent code')].every((node) => !/^•+$/.test(node.textContent ?? ''))).toBe(true)

  const current = document.querySelector('.password-result code')!.getAttribute('aria-label')
  expect(current).toBe('Mật khẩu vừa tạo')
  const copy = document.querySelector<HTMLButtonElement>('.password-result button[aria-label="Sao chép mật khẩu"]')!
  await act(async () => copy.click())
  await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce())
  expect(writeText.mock.calls[0][0].length).toBe(16)
  expect((writeText.mock.calls[0][0].match(/[^A-Za-z0-9]/g) ?? [])).toHaveLength(3)
  expect(copy.textContent).toContain('Đã chép')
  await act(async () => root.unmount())

  const reopenedRoot = createRoot(document.getElementById('root')!)
  await act(async () => reopenedRoot.render(<PasswordGenerator />))
  await vi.waitFor(() => expect(document.querySelectorAll('.password-recent>div')).toHaveLength(6))
  expect(document.querySelector('.password-recent')?.textContent).toContain('LỊCH SỬ TẠO MẬT KHẨU (6)')
  await act(async () => reopenedRoot.unmount())
})

it('restores uncapped timestamped history and migrates legacy password entries', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const legacyHistory = [
    { password: 'one', createdAt: '2026-12-17T10:00:00.000Z' },
    'legacy-password',
    ...Array.from({ length: 8 }, (_, index) => ({ password: `pass-${index}`, createdAt: '2026-12-17T11:00:00.000Z' })),
  ]
  const sessionRemove = vi.fn(async () => {})
  const localValues: Record<string, unknown> = {}
  vi.stubGlobal('chrome', { storage: {
    session: {
      get: vi.fn(async () => ({ [passwordRecentKey]: legacyHistory })),
      set: vi.fn(async () => {}),
      remove: sessionRemove,
    },
    local: {
      get: vi.fn(async () => localValues),
      set: vi.fn(async (value: Record<string, unknown>) => { Object.assign(localValues, value) }),
    },
  } })
  const root = createRoot(document.getElementById('root')!)
  await act(async () => root.render(<PasswordGenerator />))
  await vi.waitFor(() => expect(document.querySelectorAll('.password-recent>div')).toHaveLength(10))
  await vi.waitFor(() => expect(localValues[passwordRecentKey]).toHaveLength(10))
  expect(sessionRemove).toHaveBeenCalledWith(passwordRecentKey)
  expect(document.body.textContent).toContain('legacy-password')
  expect(document.querySelector('.password-recent')?.textContent).toContain('Thời gian cũ không được lưu')
  expect(document.querySelector('.password-history-toggle')).toBeNull()
  await act(async () => root.unmount())
})

it('restores and saves the options used by quick password generation', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const setOptions = vi.fn(async (_value: Record<string, unknown>) => {})
  vi.stubGlobal('chrome', { storage: {
    session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
    local: {
      get: vi.fn(async () => ({ [passwordOptionsKey]: {
        length: 24, specialCount: 4, numbers: true, lowercase: true, uppercase: false, special: false,
        excludeEnabled: true, excludeChars: '0O',
      } })),
      set: setOptions,
    },
  } })
  const root = createRoot(document.getElementById('root')!)
  await act(async () => root.render(<PasswordGenerator />))
  await vi.waitFor(() => expect(document.querySelector('.password-options-toggle')).not.toBeNull())
  await act(async () => document.querySelector<HTMLButtonElement>('.password-options-toggle')!.click())
  await vi.waitFor(() => expect(document.querySelector<HTMLInputElement>('.password-length input')?.value).toBe('24'))
  expect(document.querySelector('.password-special-count')).toBeNull()

  const checks = [...document.querySelectorAll<HTMLInputElement>('.password-checks input')]
  expect(checks[2].checked).toBe(false)
  await act(async () => checks[2].click())
  expect(setOptions.mock.calls.some(([value]) => passwordOptionsKey in value)).toBe(false)
  await act(async () => checks[3].click())
  await vi.waitFor(() => expect(document.querySelector<HTMLInputElement>('.password-special-count input')?.value).toBe('4'))
  const specialCount = document.querySelector<HTMLInputElement>('.password-special-count input')!
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    valueSetter.call(specialCount, '6')
    specialCount.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(specialCount.value).toBe('6')
  const length = document.querySelector<HTMLInputElement>('.password-length input')!
  await act(async () => {
    valueSetter.call(length, '')
    length.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(length.value).toBe('')
  await act(async () => document.querySelector<HTMLButtonElement>('.password-save-options')!.click())
  await vi.waitFor(() => expect(document.querySelector('[role="alert"]')?.textContent).toContain('4 đến 128'))
  expect(setOptions.mock.calls.some(([value]) => passwordOptionsKey in value)).toBe(false)
  await act(async () => {
    valueSetter.call(length, '32')
    length.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(length.value).toBe('32')
  await act(async () => document.querySelector<HTMLButtonElement>('.password-save-options')!.click())
  await vi.waitFor(() => expect(setOptions.mock.calls.filter(([value]) => passwordOptionsKey in value)).toHaveLength(1))
  expect(setOptions).toHaveBeenLastCalledWith({
    [passwordOptionsKey]: expect.objectContaining({
      length: 32, specialCount: 6, uppercase: true, special: true, excludeChars: '0O',
    }),
  })
  expect(document.querySelector('[role="status"]')).toBeNull()
  await act(async () => root.unmount())
})
