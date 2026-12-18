/**
 * ErrorBoundary — the app must never go blank. A crash inside a screen shows
 * the fox, the real error, and a way back, instead of a white void.
 */
import { Component, type ErrorInfo, type ReactNode } from "react";
import { TeacherSprite } from "./TeacherSprite";

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Kitsune screen crashed:", error, info.componentStack);
  }

  reset = () => this.setState({ error: null });

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="flex-1 flex flex-col items-center justify-center gap-gutter-md p-gutter-xl text-center">
        <TeacherSprite state="sad" size={144} className="w-36 h-36" />
        <h1 className="font-headline text-headline-md">Something broke on this screen</h1>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-lg">
          The teacher caught it before it reached you. The rest of the app is fine — try again, or report this line:
        </p>
        {/* mono-md, not mono-sm: an 11px error the user is asked to report is prose to
                read carefully, not tabular metadata */}
        <p className="font-mono text-mono-md max-w-lg break-all" style={{ color: "var(--color-dark-error)" }}>
          {this.state.error.message || "unknown error"}
        </p>
        <div className="flex gap-gutter-sm flex-wrap justify-center">
          <button className="chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} onClick={this.reset}>
            Try again
          </button>
          <button
            className="chip"
            onClick={() => {
              // navigate OUT, don't reload the same route: reloading keeps the
              // hash, so a crashing screen becomes a permanent crash loop
              this.reset();
              location.hash = "#/library";
            }}
          >
            Back to Library
          </button>
          <button className="chip" onClick={() => location.reload()}>
            Reload the app
          </button>
        </div>
      </main>
    );
  }
}