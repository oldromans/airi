import type { BrowserWindow } from 'electron'

import { attemptAsync } from 'es-toolkit'

import { useLoop } from './loop'
import { onWindowClosed } from './window-closed'

const rendererDisposedMessage = 'Render frame was disposed before WebFrameMain could be accessed'

export function safeClose(window?: BrowserWindow | null): boolean {
  if (!window) {
    return false
  }
  if (isRendererUnavailable(window)) {
    return false
  }

  window.close()
  return true
}

export function isRendererUnavailable(window: BrowserWindow) {
  return window.isDestroyed() || window?.webContents?.isDestroyed() || window?.webContents?.isCrashed()
}

export function shouldStopForRendererError(error: unknown) {
  if (!(error instanceof Error) || !error.message) {
    return false
  }

  return error.message.includes(rendererDisposedMessage)
}

export function stopLoopWhenRendererIsGone(window: BrowserWindow, stop: () => void) {
  onWindowClosed(window, stop)
  window.webContents.on('destroyed', stop)
  window.webContents.on('render-process-gone', stop)
}

function ensureRendererIsAvailable(window: BrowserWindow, stop: () => void) {
  if (isRendererUnavailable(window)) {
    stop()
    return false
  }

  return true
}

export function createRendererLoop(params: { window: BrowserWindow, run: () => Promise<void> | void, interval?: number, autoStart?: boolean }) {
  const { start, stop } = useLoop(async () => {
    if (!ensureRendererIsAvailable(params.window, stop)) {
      return
    }

    const [error] = await attemptAsync(async () => {
      await params.run()
    })

    if (!error) {
      return
    }

    if (shouldStopForRendererError(error)) {
      stop()
      return
    }

    throw error
  }, {
    // `startLoop` below owns starting, so an `autoStart` loop also waits for
    // a visible window.
    autoStart: false,
    interval: params.interval,
  })

  stopLoopWhenRendererIsGone(params.window, stop)

  // A hidden window paints nothing, so its renderer has no use for what the
  // loop sends. The loop pauses while the window is hidden and resumes when
  // the window shows again, if it was started and not stopped since.
  let started = false

  const startLoop = () => {
    started = true
    if (!ensureRendererIsAvailable(params.window, stop)) {
      return
    }

    if (params.window.isVisible()) {
      start()
    }
  }

  const stopLoop = () => {
    started = false
    stop()
  }

  const resumeLoop = () => {
    if (started) {
      startLoop()
    }
  }

  // `isVisible()` can still read false while the window manager maps a restored
  // window, so these events resume the loop without that check.
  const resumeLoopAfterRestore = () => {
    if (started && ensureRendererIsAvailable(params.window, stop)) {
      start()
    }
  }

  params.window.on('hide', stop)
  params.window.on('show', resumeLoop)
  // NOTICE:
  // On Linux X11, a restore after a minimize can emit `restore` without `show`.
  // A paused loop then leaves a click-through window with a stale cursor.
  // Source: a Cinnamon desktop on X11, controls and chat lost clicks after a restore.
  // Removal: when Electron emits `show` for every restore on Linux.
  params.window.on('restore', resumeLoopAfterRestore)
  params.window.on('focus', resumeLoopAfterRestore)

  if (params.autoStart) {
    startLoop()
  }

  return {
    start: startLoop,
    stop: stopLoop,
  }
}
