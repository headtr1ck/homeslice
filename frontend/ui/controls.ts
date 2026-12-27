// The controls the settings share (the editor's panels, the card's editor), in Home Assistant's
// colours: a row with what it is on the left and its value on the right, switches, chips.

import { css, html, nothing, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import { isIcon } from "../ha/hass";

/** What it is on the left (`note` small below it), its control on the right. */
export const row = (label: string, control: unknown, note?: string) =>
  html`<label class="set-row"><span>${label}${note ? html`<small>${note}</small>` : nothing}</span>${control}</label>`;

/** A name to type, or an icon's (mdi:sofa), which shows in the field, already while typing. */
export const nameField = (label: string, o: { id: string; value?: string; usual: string; hint: string }, change: (name: string | undefined) => void) => {
  const icon = (name: string) => (isIcon(name.trim()) ? name.trim() : "");
  return html`<label class="named">${label}
      <input data-name-field=${o.id} placeholder=${o.usual} .value=${o.value ?? ""}
        @input=${(e: Event) => (e.target as HTMLInputElement).nextElementSibling!.setAttribute("icon", icon((e.target as HTMLInputElement).value))}
        @change=${(e: Event) => change((e.target as HTMLInputElement).value.trim() || undefined)} />
      <ha-icon icon=${icon(o.value ?? "")}></ha-icon>
    </label>
    <p class="muted">${o.hint}</p>`;
};

/** On or off. */
export const toggle = (on: boolean, change: (on: boolean) => void, options: { id?: string; disabled?: boolean } = {}): TemplateResult =>
  html`<input type="checkbox" role="switch" class="switch" data-id=${options.id ?? nothing} .checked=${live(on)} ?disabled=${options.disabled} @change=${(e: Event) => change((e.target as HTMLInputElement).checked)} />`;

/** A slider with its value at the end, which follows while it moves (`full`: what 100 % is). */
export const slider = (label: string, value: number, full: number, input: TemplateResult) => {
  const percent = (v: number) => `${Math.round((v / full) * 100)} %`;
  return row(label, html`<span class="slide" @input=${(e: Event) => ((e.currentTarget as HTMLElement).querySelector("output")!.value = percent(Number((e.target as HTMLInputElement).value)))}>${input}<output .value=${percent(value)}></output></span>`);
};

/** Several of a few things: a tap puts one on or off. */
export const chips = (items: { id: string; name: string; on: boolean }[], change: (id: string, on: boolean) => void, label: string) =>
  html`<div class="chips" role="group" aria-label=${label}>
    ${items.map((x) => html`<button type="button" data-chip=${x.id} aria-pressed=${x.on} @click=${() => change(x.id, !x.on)}>${x.on ? html`<ha-icon icon="mdi:check"></ha-icon>` : nothing}${x.name}</button>`)}
  </div>`;

/** Several of a few things under their title. */
export const pick = (label: string, items: Parameters<typeof chips>[0], change: Parameters<typeof chips>[1]) => html`<div class="pick"><span>${label}</span>${chips(items, change, label)}</div>`;

/** Things that can be added: they take a line of their own only once they are there. */
export const addChips = (items: { id: string; name: string }[], add: (id: string) => void) =>
  items.length ? html`<div class="chips add">${items.map((x) => html`<button type="button" data-add=${x.id} @click=${() => add(x.id)}><ha-icon icon="mdi:plus"></ha-icon>${x.name}</button>`)}</div>` : nothing;

/** A button that is only an icon; its name shows on hover and is read out. */
export const iconButton = (icon: string, name: string, press: () => void) =>
  html`<button type="button" class="icon" title=${name} aria-label=${name} @click=${press}><ha-icon icon=${icon}></ha-icon></button>`;

/** Turning by a quarter: which way it goes shows at a glance. */
export const TURN = { left: "mdi:rotate-left-variant", right: "mdi:rotate-right-variant" };

export const controls = css`
  /* a setting: its title on the left, its field on the right, all fields one below the other */
  label.set-row,
  label:has(> select):not(.check, .file),
  label:has(> input:not([type="checkbox"], [type="radio"], [type="file"])):not(.check, .file) {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    align-items: center;
    gap: 4px 12px;
    min-height: 40px;
    font-size: 14px;
    color: var(--primary-text-color, #e1e1e1);
  }
  label:has(> select):not(.check, .file) > select,
  label:has(> input):not(.check, .file) > input:not(.switch),
  label.set-row > select {
    grid-column: 2;
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    margin: 0;
    text-overflow: ellipsis;
  }
  .set-row > input.switch {
    justify-self: end;
  }
  /* (a switch is small: its title has the line) */
  label.set-row:has(> input.switch) {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .slide {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .slide > input {
    flex: 1;
    min-width: 0;
    margin: 0;
    padding: 0;
    accent-color: var(--primary-color, #03a9f4);
  }
  .slide > output {
    min-width: 44px;
    text-align: end;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  /* on or off: its title on the left, the switch on the right, alone on its line */
  label.check {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 4px 12px;
    min-height: 40px;
    font-size: 14px;
    color: var(--primary-text-color, #e1e1e1);
  }
  label.check > input[type="checkbox"]:not(.switch) {
    order: 1;
    margin-inline-start: auto;
  }
  .row > label.check {
    flex: 1 1 100%;
  }
  .pick {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px 0;
    font-size: 14px;
    color: var(--primary-text-color, #e1e1e1);
  }
  /* a name that can be an icon: the icon at the end of the field */
  label.named > input {
    grid-row: 1;
    padding-inline-end: 40px;
  }
  label.named > ha-icon {
    grid-area: 1 / 2;
    justify-self: end;
    margin-inline-end: 10px;
    pointer-events: none;
    --mdc-icon-size: 20px;
  }
  .set-row small {
    display: block;
    font-size: 12px;
    color: var(--secondary-text-color, #9b9b9b);
  }
  /* a picker that opens: beside its title while closed, over the whole width open */
  .picked {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    align-items: center;
    gap: 4px 12px;
    min-height: 40px;
  }
  .picked.picked > span {
    margin: 0;
    font-size: 14px;
    color: var(--primary-text-color, #e1e1e1);
  }
  .picked > details {
    grid-column: 2;
    min-width: 0;
    margin: 0;
  }
  .picked > details[open] {
    grid-column: 1 / -1;
  }
  /* a title and its buttons, which wrap below each other beside it (2fr of the width and the gap) */
  .choices:not(.pictured),
  .finishes,
  .widths,
  .wall-views {
    position: relative;
    align-items: center;
    min-height: 40px;
    box-sizing: border-box;
    padding-inline-start: calc(40% + 7px);
  }
  :is(.choices:not(.pictured), .finishes, .widths, .wall-views) > span.muted {
    position: absolute;
    inset-inline-start: 0;
    top: 0;
    display: flex;
    align-items: center;
    width: 40%;
    min-height: 40px;
    font-size: 14px;
    line-height: 1.2;
    color: var(--primary-text-color, #e1e1e1);
  }
  /* several of them (width, depth, height): each on its own line */
  .row:has(> label > select, > label > input) {
    flex-wrap: wrap;
  }
  .row > label:has(> select, > input, > .slide):not(.check, .file) {
    flex: 1 1 100%;
  }
  /* phones: the title above its field */
  @media (max-width: 700px) {
    label.set-row:has(> .slide),
    label:has(> select):not(.check, .file),
    label:has(> input:not(.switch, [type="checkbox"], [type="radio"], [type="file"])):not(.check, .file) {
      grid-template-columns: minmax(0, 1fr);
    }
    label:has(> select):not(.check, .file) > select,
    label:has(> input):not(.check, .file) > input:not(.switch) {
      grid-column: 1;
    }
    label.named > input {
      grid-row: 2;
    }
    label.named > ha-icon {
      grid-area: 2 / 1;
    }
    .picked {
      grid-template-columns: minmax(0, 1fr);
    }
    .picked > details {
      grid-column: 1;
    }
    .choices:not(.pictured),
    .finishes,
    .widths,
    .wall-views {
      padding-inline-start: 0;
    }
    :is(.choices:not(.pictured), .finishes, .widths, .wall-views) > span.muted {
      position: static;
      width: 100%;
      min-height: 0;
    }
  }
  :is(input.switch, label.check > input[type="checkbox"]) {
    appearance: none;
    flex: none;
    position: relative;
    width: 40px;
    height: 24px;
    min-height: 0;
    margin: 0;
    padding: 0;
    border: none;
    border-radius: 12px;
    background: color-mix(in srgb, var(--secondary-text-color, #9b9b9b) 40%, transparent);
    cursor: pointer;
    transition: background 0.15s;
  }
  :is(input.switch, label.check > input[type="checkbox"])::after {
    content: "";
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.15s;
  }
  :is(input.switch, label.check > input[type="checkbox"]):checked {
    background: var(--primary-color, #03a9f4);
  }
  :is(input.switch, label.check > input[type="checkbox"]):checked::after {
    transform: translateX(16px);
  }
  :is(input.switch, label.check > input[type="checkbox"]):disabled {
    opacity: 0.5;
    cursor: default;
  }
  :is(input.switch, label.check > input[type="checkbox"]):focus-visible,
  .chips button:focus-visible {
    outline: 2px solid var(--primary-color, #03a9f4);
    outline-offset: 2px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chips button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    padding: 0 12px;
    border: 1px solid transparent;
    border-radius: 16px;
    background: color-mix(in srgb, var(--primary-text-color, #e1e1e1) 7%, transparent);
    color: var(--secondary-text-color, #9b9b9b);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
    --mdc-icon-size: 16px;
  }
  .chips button[aria-pressed="true"] {
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 25%, transparent);
    color: var(--primary-text-color, #e1e1e1);
  }
  .chips.add button {
    border: 1px dashed var(--divider-color, #444);
    background: none;
  }
  @media (prefers-reduced-motion: reduce) {
    :is(input.switch, label.check > input[type="checkbox"]),
    :is(input.switch, label.check > input[type="checkbox"])::after {
      transition: none;
    }
  }
`;
