import { beforeEach, describe, expect, it, vi } from 'vitest'

function createHook() {
  return { start: vi.fn(), stop: vi.fn() }
}

describe('acquireUiohook', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('starts the hook once and stops it with the last lease', async () => {
    const { acquireUiohook } = await import('./uiohook-lease')
    const hook = createHook()
    const target: Parameters<typeof acquireUiohook>[0] = hook as never

    const releaseShortcut = acquireUiohook(target)
    const releaseCursor = acquireUiohook(target)
    expect(hook.start).toHaveBeenCalledTimes(1)

    releaseShortcut()
    releaseShortcut()
    expect(hook.stop).not.toHaveBeenCalled()

    releaseCursor()
    expect(hook.stop).toHaveBeenCalledTimes(1)

    acquireUiohook(target)
    expect(hook.start).toHaveBeenCalledTimes(2)
  })

  it('takes no lease when the hook fails to start', async () => {
    const { acquireUiohook } = await import('./uiohook-lease')
    const hook = createHook()
    hook.start.mockImplementationOnce(() => {
      throw new Error('denied')
    })
    const target: Parameters<typeof acquireUiohook>[0] = hook as never

    expect(() => acquireUiohook(target)).toThrow('denied')
    const release = acquireUiohook(target)
    expect(hook.start).toHaveBeenCalledTimes(2)
    release()
    expect(hook.stop).toHaveBeenCalledTimes(1)
  })
})
