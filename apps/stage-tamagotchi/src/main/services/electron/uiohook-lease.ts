import type { uIOhook as UiohookInstance } from 'uiohook-napi'

type Uiohook = typeof UiohookInstance

let holders = 0
let running = false

/**
 * Starts the shared libuiohook hook for one more holder.
 *
 * The push-to-talk shortcut driver and the Linux cursor source both read the
 * same process-wide hook. A holder that stops the hook directly would stop it
 * for the other one, so each holder takes a lease and the hook stops with the
 * last lease.
 *
 * Returns the release function, or throws when the hook fails to start.
 */
export function acquireUiohook(hook: Uiohook): () => void {
  if (!running) {
    // NOTICE:
    // uIOhook.start() can deadlock the macOS main process and freeze the app.
    // uiohook-napi 1.5.5 calls uv_cond_wait() in hook_enable() without a predicate loop.
    // Source: src/lib/uiohook_worker.c, https://github.com/SnosMe/uiohook-napi/issues/67.
    // Remove when a release with the fix ships prebuilds for every AIRI platform.
    hook.start()
    running = true
  }
  holders++

  let released = false
  return () => {
    if (released)
      return
    released = true
    holders--
    if (holders > 0 || !running)
      return
    running = false
    hook.stop()
  }
}
