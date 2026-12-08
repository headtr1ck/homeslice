// Snow depth from a Home Assistant sensor: its state in its own unit (cm, mm, m, in, ft).

/** Metres per unit a snow-depth sensor may report in (cm when it names none). */
const PER_UNIT: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, '"': 0.0254, ft: 0.3048 };

/** How deep the snow lies, in metres, from a sensor's state; null when it says nothing usable. */
export function snowMetres(state: { state: string; attributes?: { unit_of_measurement?: unknown } } | undefined): number | null {
  if (!state) return null;
  const value = Number(state.state);
  if (!Number.isFinite(value) || value < 0) return null;
  const unit = typeof state.attributes?.unit_of_measurement === "string" ? state.attributes.unit_of_measurement.trim().toLowerCase() : "cm";
  const per = PER_UNIT[unit];
  return per === undefined ? null : value * per;
}
