// Convierte las URLs de un texto en enlaces clicables (notas, tareas…)
export default function Linkified({ text, color }) {
  const parts = String(text ?? "").split(/(https?:\/\/[^\s]+)/g);
  return parts.map((p, i) =>
    /^https?:\/\//.test(p) ? (
      <a key={i} href={p} target="_blank" rel="noopener noreferrer" style={{ color }} className="underline underline-offset-2 break-all" onClick={(e) => e.stopPropagation()}>
        {p}
      </a>
    ) : (
      <span key={i}>{p}</span>
    )
  );
}
