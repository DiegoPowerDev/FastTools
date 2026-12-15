// Estado vacío reutilizable para herramientas que esperan un archivo o acción.
export default function EmptyState({ icon: Icon, title, hint, active = false }) {
  return (
    <div className="ft-empty select-none" data-active={active}>
      {Icon && (
        <Icon
          size={40}
          strokeWidth={1.5}
          className={active ? "animate-bounce" : "opacity-80"}
        />
      )}
      <div className="ft-empty-title">{title}</div>
      {hint && <div className="ft-empty-hint">{hint}</div>}
    </div>
  );
}
