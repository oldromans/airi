import type { Point } from 'electron'
import type { UiohookMouseEvent } from 'uiohook-napi'

import process from 'node:process'

import { errorMessageFrom } from '@moeru/std'
import { screen } from 'electron'

import { onAppBeforeQuit } from '../../libs/bootkit/lifecycle'
import { acquireUiohook } from './uiohook-lease'

/** The last pointer position from the desktop hook, in physical screen pixels. */
let hookPosition: Point | undefined
let hookRequested = false

function shouldUseDesktopHook(platform: NodeJS.Platform, sessionType: string | undefined) {
  // XRecord, which libuiohook uses on Linux, cannot observe native Wayland clients.
  return platform === 'linux' && sessionType !== 'wayland'
}

async function startDesktopHook() {
  const { uIOhook } = await import('uiohook-napi')
  const onMouseMove = (event: UiohookMouseEvent) => {
    hookPosition = { x: event.x, y: event.y }
  }
  uIOhook.on('mousemove', onMouseMove)
  try {
    const release = acquireUiohook(uIOhook)
    onAppBeforeQuit(() => {
      uIOhook.removeListener('mousemove', onMouseMove)
      release()
    })
  }
  catch (error) {
    uIOhook.removeListener('mousemove', onMouseMove)
    throw error
  }
}

/**
 * Returns the cursor position in Electron logical coordinates.
 *
 * On Linux X11 this reads the pointer from the libuiohook desktop hook. The
 * hook starts on the first call. Until it reports a move, and on every other
 * platform, the position comes from `screen.getCursorScreenPoint()`.
 */
export function getCursorScreenPoint(
  platform: NodeJS.Platform = process.platform,
  sessionType: string | undefined = process.env.XDG_SESSION_TYPE,
): Point {
  if (!shouldUseDesktopHook(platform, sessionType))
    return screen.getCursorScreenPoint()

  // NOTICE:
  // On X11, `screen.getCursorScreenPoint()` keeps the last position that reached
  // an AIRI window. A click-through window gets no events, so it freezes.
  // Source: Cinnamon on X11, Electron 43, a windowless test app.
  // Removal: when Electron reports the live X11 pointer.
  if (!hookRequested) {
    hookRequested = true
    startDesktopHook().catch((error) => {
      console.warn('[cursor] The desktop hook is unavailable, the cursor can freeze over click-through windows:', errorMessageFrom(error) ?? 'unknown')
    })
  }

  if (!hookPosition)
    return screen.getCursorScreenPoint()

  return screen.screenToDipPoint(hookPosition)
}
