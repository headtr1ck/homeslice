// The controls the settings share (the editor's panels, the card's editor), in Home Assistant's
// colours: a row with what it is on the left and its value on the right, switches, chips.

import { css, html, nothing, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";

/** What it is on the left (`note` small below it), its control on the right. */
export const row = (label: string, control: unknown, note?: string) =>
  html`<label class="set-row"><span>${label}${note ? html`<small>${note}</small>` : nothing}</span>${control}</label>`;

/** On or off. */
export const toggle = (on: boolean, change: (on: boolean) => void, options: { id?: string; disabled?: boolean } = {}): TemplateResult =>
  html`<input type="checkbox" role="switch" class="switch" data-id=${options.id ?? nothing} .checked=${live(on)} ?disabled=${options.disabled} @change=${(e: Event) => change((e.target as HTMLInputElement).checked)} />`;

/** Several of a few things: a tap puts one on or off. */
export const chips = (items: { id: string; name: string; on: boolean }[], change: (id: string, on: boolean) => void, label: string) =>
  html`<div class="chips" role="group" aria-label=${label}>
    ${items.map((x) => html`<button type="button" data-chip=${x.id} aria-pressed=${x.on} @click=${() => change(x.id, !x.on)}>${x.on ? html`<ha-icon icon="mdi:check"></ha-icon>` : nothing}${x.name}</button>`)}
  </div>`;

/** Things that can be added: they take a line of their own only once they are there. */
export const addChips = (items: { id: string; name: string }[], add: (id: string) => void) =>
  items.length ? html`<div class="chips add">${items.map((x) => html`<button type="button" data-add=${x.id} @click=${() => add(x.id)}><ha-icon icon="mdi:plus"></ha-icon>${x.name}</button>`)}</div>` : nothing;

export const controls = css`
  label.set-row {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 40px;
    font-size: 14px;
    color: var(--primary-text-color, #e1e1e1);
  }
  .set-row > span {
    flex: 1 1 40%;
    min-width: 0;
  }
  .set-row small {
    display: block;
    font-size: 12px;
    color: var(--secondary-text-color, #9b9b9b);
  }
  .set-row > select,
  .set-row > input:not(.switch) {
    flex: 0 1 60%;
    min-width: 0;
    box-sizing: border-box;
    text-overflow: ellipsis;
  }
  input.switch {
    appearance: none;
    flex: none;
    position: relative;
    width: 40px;
    height: 24px;
    margin: 0;
    padding: 0;
    border: none;
    border-radius: 12px;
    background: color-mix(in srgb, var(--secondary-text-color, #9b9b9b) 40%, transparent);
    cursor: pointer;
    transition: background 0.15s;
  }
  input.switch::after {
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
  input.switch:checked {
    background: var(--primary-color, #03a9f4);
  }
  input.switch:checked::after {
    transform: translateX(16px);
  }
  input.switch:disabled {
    opacity: 0.5;
    cursor: default;
  }
  input.switch:focus-visible,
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
    input.switch,
    input.switch::after {
      transition: none;
    }
  }
`;
