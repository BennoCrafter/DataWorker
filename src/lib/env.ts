// Evaluated before the browser mock installs its fake __TAURI_INTERNALS__, so this stays honest.
export const isDesktop = '__TAURI_INTERNALS__' in window
export const isMac = navigator.userAgent.includes('Mac')
