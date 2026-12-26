// A light running an effect, as it looks at a moment: its colour turning round the hues, its
// brightness breathing, flickering like a candle or flashing. Pure, so the frame loop only asks.
import type { LightEffect } from "../ha/hass";

/**
 * How far something that repeats moves on in one frame: as far as it should, at most 0.4 of its
 * period (a fan's blades, a beat, a flash). Further, the pictures would show it standing still or
 * running backwards, as wheels do in films: on a slow screen it goes slower instead.
 */
export const visibleStep = (step: number, period: number) => Math.min(step, 0.4 * period);

export interface EffectLook {
  rgb: [number, number, number];
  brightness: number;
  effect?: LightEffect;
}

/** A number from 0 to 1 for a name, so lamps don't all flicker or turn in step. */
export function effectSeed(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/** A fully saturated colour at a hue (0..1), bright as the light's own colour was. */
function hue(h: number, rgb: [number, number, number]): [number, number, number] {
  const peak = Math.max(...rgb, 1);
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return peak * (1 - Math.max(0, Math.min(1, Math.min(k, 4 - k))));
  };
  return [f(5), f(3), f(1)];
}

/**
 * The light at time `t` (seconds). A rainbow takes about eight seconds round the hues; a pulse
 * breathes every two and a half, never quite going out; a flicker wanders like a flame
 * (a few slow waves, no random jumps, so frames 66 ms apart still look smooth); a strobe flashes
 * twice a second. Without an effect the light is as it is.
 */
export function effectAt(look: EffectLook, t: number, seed = 0): EffectLook {
  const { rgb, brightness, effect } = look;
  switch (effect) {
    case "rainbow":
      return { rgb: hue((t / 8 + seed) % 1, rgb), brightness, effect };
    case "pulse":
      return { rgb, brightness: brightness * (0.25 + 0.75 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 2.5))), effect };
    case "flicker": {
      const p = seed * 100;
      const wave = Math.sin(t * 7.3 + p) * 0.5 + Math.sin(t * 13.1 + p * 1.7) * 0.3 + Math.sin(t * 23.7 + p * 2.3) * 0.2;
      return { rgb, brightness: brightness * (0.78 + 0.22 * wave), effect };
    }
    case "strobe":
      return { rgb, brightness: (t * 2 + seed) % 1 < 0.35 ? brightness : brightness * 0.08, effect };
    default:
      return look;
  }
}
