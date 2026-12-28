"use client";
import { Component } from "react";
import { IconAlertTriangle, IconRefresh } from "@tabler/icons-react";

// Si una herramienta falla, solo su tarjeta muestra el error;
// el resto de la app sigue funcionando.
export default class ToolErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, attempt: 0 };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(`[${this.props.name}] crashed:`, error, info?.componentStack);
  }

  retry = () => {
    this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));
  };

  render() {
    if (!this.state.error) {
      // La key fuerza un montaje limpio al reintentar
      return <div key={this.state.attempt} className="contents">{this.props.children}</div>;
    }
    return (
      <div className="h-full w-full flex flex-col items-center justify-center gap-3 p-6 text-center bg-black/70">
        <IconAlertTriangle size={40} stroke={1.5} />
        <div className="ft-title uppercase">{this.props.name} falló</div>
        <p className="font-mono text-xs text-ft-ink/60 max-w-sm break-words">
          {String(this.state.error?.message || this.state.error).slice(0, 160)}
        </p>
        <button
          onClick={this.retry}
          className="ft-tool mt-1 px-4 py-2 flex items-center gap-2 font-semibold uppercase tracking-wider text-sm"
        >
          <IconRefresh size={18} /> Reintentar
        </button>
      </div>
    );
  }
}
