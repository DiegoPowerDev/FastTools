// Cálculo compartido de la rotación de fondos (fondo y configuración).
// El turno sale de la hora: todos los dispositivos muestran el mismo fondo
// sin escrituras periódicas. "offset" permite saltar al siguiente a mano.
export const rotationPeriod = (minutes) => Math.max(1, Number(minutes) || 30) * 60 * 1000;
export const rotationSlot = (minutes, now = Date.now()) => Math.floor(now / rotationPeriod(minutes));
export const rotationIndex = (slot, offset, count) => {
  if (!count) return 0;
  const i = (slot + (Number(offset) || 0)) % count;
  return i < 0 ? i + count : i;
};
