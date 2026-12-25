import { Component, type ReactNode } from 'react'

/** Fängt unerwartete Fehler ab. Die gespeicherten Daten sind davon nicht betroffen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h1 className="text-xl font-semibold">Hier ist etwas schiefgegangen</h1>
        <p className="mt-2 text-muted">Deine Daten sind weiterhin auf diesem Gerät gespeichert. Lade die App neu. Tritt der Fehler wieder auf, erstelle zuerst ein Backup.</p>
        <p className="mt-4 flex justify-center gap-6 font-medium text-accent underline">
          <button type="button" className="min-h-11 underline" onClick={() => location.reload()}>Neu laden</button>
          <button type="button" className="min-h-11 underline" onClick={() => { location.hash = '#/backup'; location.reload() }}>Zum Backup</button>
        </p>
      </div>
    )
  }
}
