import React from 'react';

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    const message =
      error instanceof Error
        ? `${error.name}: ${error.message}`
        : typeof error === 'string'
          ? error
          : 'Неизвестная ошибка интерфейса';
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('[AppErrorBoundary]', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetAndReload = () => {
    try {
      window.localStorage.clear();
    } catch {
      // ignore storage errors
    }
    try {
      window.sessionStorage.clear();
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-[#0e2629] p-6 text-center text-stone-100"
        >
          <div className="max-w-lg w-full rounded-2xl border border-rose-400/40 bg-[#0b1f23] p-6 shadow-2xl space-y-4">
            <h1 className="font-display text-xl font-extrabold text-amber-100">
              Произошла ошибка при отображении игры
            </h1>
            <p className="rounded-xl bg-rose-950/60 border border-rose-400/30 p-3 text-left font-mono text-xs text-rose-200 break-words">
              {this.state.errorMessage}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950 cursor-pointer transition"
              >
                Перезагрузить
              </button>
              <button
                type="button"
                onClick={this.handleResetAndReload}
                className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-4 py-2 text-sm font-semibold text-stone-100 cursor-pointer transition"
              >
                Сбросить сохранения и перезагрузить
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
