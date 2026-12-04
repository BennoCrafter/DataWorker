// Custom confirmation dialog (no native macOS alerts). Stub — the design agent replaces the body with an animated in-app dialog; keep this signature.
export function confirmDialog(message: string, opts: { okLabel?: string; danger?: boolean } = {}): Promise<boolean> {
  void opts
  return Promise.resolve(window.confirm(message))
}
