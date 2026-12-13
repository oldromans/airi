import type { BrowserWindow } from 'electron'

import { EventEmitter } from 'node:events'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createRendererLoop } from './renderer-loop'

/** A real `BrowserWindow` needs the Electron binary. The loop uses only window events and visibility. */
function createWindow() {
  const emitter = new EventEmitter()
  const state = { visible: true }
  const mock = Object.assign(emitter, {
    isDestroyed: () => false,
    isVisible: () => state.visible,
    webContents: Object.assign(new EventEmitter(), {
      isCrashed: () => false,
      isDestroyed: () => false,
    }),
  })
  const window: BrowserWindow = mock as never
  return { emitter, state, window }
}

describe('createRendererLoop', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('pauses while the window is hidden and resumes on show', async () => {
    const { emitter, state, window } = createWindow()
    const run = vi.fn()
    const loop = createRendererLoop({ window, run, interval: 10 })
    loop.start()

    await vi.advanceTimersByTimeAsync(30)
    const runsBeforeHide = run.mock.calls.length
    expect(runsBeforeHide).toBeGreaterThan(0)

    state.visible = false
    emitter.emit('hide')
    await vi.advanceTimersByTimeAsync(50)
    expect(run.mock.calls.length).toBe(runsBeforeHide)

    state.visible = true
    emitter.emit('show')
    await vi.advanceTimersByTimeAsync(30)
    expect(run.mock.calls.length).toBeGreaterThan(runsBeforeHide)
    loop.stop()
  })

  // ROOT CAUSE:
  //
  // On Linux X11, a minimize emits `hide`, but a restore can emit only `restore`
  // and `focus`. The loop resumed only on `show`, so the cursor stayed stale and a
  // click-through window never took clicks again.
  it('resumes after a restore that emits no show event', async () => {
    const { emitter, state, window } = createWindow()
    const run = vi.fn()
    const loop = createRendererLoop({ window, run, interval: 10 })
    loop.start()

    state.visible = false
    emitter.emit('hide')
    await vi.advanceTimersByTimeAsync(10)
    const runsWhileMinimized = run.mock.calls.length
    await vi.advanceTimersByTimeAsync(50)
    expect(run.mock.calls.length).toBe(runsWhileMinimized)

    // The window manager can still report the window as not visible at this point.
    emitter.emit('restore')
    await vi.advanceTimersByTimeAsync(30)
    expect(run.mock.calls.length).toBeGreaterThan(runsWhileMinimized)
    loop.stop()
  })

  it('does not resume on restore after the loop was stopped', async () => {
    const { emitter, window } = createWindow()
    const run = vi.fn()
    const loop = createRendererLoop({ window, run, interval: 10 })
    loop.start()
    loop.stop()
    await vi.advanceTimersByTimeAsync(10)
    const runsAfterStop = run.mock.calls.length

    emitter.emit('restore')
    emitter.emit('focus')
    await vi.advanceTimersByTimeAsync(50)
    expect(run.mock.calls.length).toBe(runsAfterStop)
  })
})
