import type { UiohookMouseEvent } from 'uiohook-napi'

import { beforeEach, describe, expect, it, vi } from 'vitest'

async function setupMocks(options: { startThrows?: boolean } = {}) {
  const listeners = new Map<string, Array<(event: UiohookMouseEvent) => void>>()
  const hook = {
    on: vi.fn((name: string, listener: (event: UiohookMouseEvent) => void) => {
      listeners.set(name, [...(listeners.get(name) ?? []), listener])
    }),
    removeListener: vi.fn((name: string, listener: (event: UiohookMouseEvent) => void) => {
      listeners.set(name, (listeners.get(name) ?? []).filter(item => item !== listener))
    }),
    start: vi.fn(() => {
      if (options.startThrows)
        throw new Error('XRecord is unavailable')
    }),
    stop: vi.fn(),
  }
  const electronCursor = { x: 10, y: 20 }
  const screen = {
    getCursorScreenPoint: vi.fn(() => ({ ...electronCursor })),
    // A display scale of 2 shows that hook positions convert to logical coordinates.
    screenToDipPoint: vi.fn((point: { x: number, y: number }) => ({ x: point.x / 2, y: point.y / 2 })),
  }

  vi.doMock('uiohook-napi', () => ({ uIOhook: hook }))
  vi.doMock('electron', () => ({ screen }))
  vi.doMock('../../libs/bootkit/lifecycle', () => ({ onAppBeforeQuit: vi.fn() }))

  const { getCursorScreenPoint } = await import('./cursor-screen-point')

  function move(x: number, y: number) {
    for (const listener of listeners.get('mousemove') ?? [])
      listener({ x, y } as UiohookMouseEvent)
  }

  return { getCursorScreenPoint, hook, move, screen, listeners }
}

describe('getCursorScreenPoint', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('reads Electron on platforms that do not need the desktop hook', async () => {
    const m = await setupMocks()

    expect(m.getCursorScreenPoint('darwin', undefined)).toEqual({ x: 10, y: 20 })
    expect(m.getCursorScreenPoint('linux', 'wayland')).toEqual({ x: 10, y: 20 })
    await vi.dynamicImportSettled()
    expect(m.hook.start).not.toHaveBeenCalled()
  })

  // ROOT CAUSE:
  //
  // On Linux X11, Electron keeps the pointer of the last mouse event that reached
  // an AIRI window. A click-through window gets no events, so the position froze.
  it('follows the desktop hook on Linux X11 after the first move', async () => {
    const m = await setupMocks()

    expect(m.getCursorScreenPoint('linux', 'x11')).toEqual({ x: 10, y: 20 })
    await vi.dynamicImportSettled()
    expect(m.hook.start).toHaveBeenCalledTimes(1)

    m.move(400, 600)
    expect(m.getCursorScreenPoint('linux', 'x11')).toEqual({ x: 200, y: 300 })
    m.move(500, 700)
    expect(m.getCursorScreenPoint('linux', 'x11')).toEqual({ x: 250, y: 350 })
    expect(m.hook.start).toHaveBeenCalledTimes(1)
  })

  it('keeps reading Electron when the desktop hook fails to start', async () => {
    const m = await setupMocks({ startThrows: true })

    m.getCursorScreenPoint('linux', 'x11')
    await vi.dynamicImportSettled()
    await Promise.resolve()

    expect(m.listeners.get('mousemove')).toEqual([])
    expect(m.getCursorScreenPoint('linux', 'x11')).toEqual({ x: 10, y: 20 })
  })
})
