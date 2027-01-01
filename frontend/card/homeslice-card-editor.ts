// The visual editor of the house card (in the dashboard's card dialog): pick the house,
// turn the little preview into the angle the card should show, and set the look.

import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { signPhotosWith } from "../ha/photos";
import { HEATMAPS, VALUE_KINDS, entityName, measures, type Hass } from "../ha/hass";
import { REVERSE_DRAG, ROOM_ACTIONS, type RoomAction, asControls, isEntity, isFloors, isJoined, isPreset, isRooms, LAYOUTS, STYLES, looksOf, modesOf, planTurn, layoutOf, positionOf, POSITIONS, ROOM_SHOWS, ROOM_SWITCHES, buttonsOf, excluded, isTiles, showOf, TOOLS, type Control, type ControlGroup, type PlanTurn, type RoomShow, type Rooms, type RoomSwitch, type SmallButton, type Tool } from "./controls";
import { loadLanguage, localize, type StringKey } from "../i18n/localize";
import { expandHouse } from "../model/expand";
import { cardRoom, cardRooms, clearedOutdoors, names, namesFloor, onlyRooms, writeCardRooms, type CardRoom } from "../model/rooms";
import type { House, Room } from "../model/types";
import { deriveWalls, type Wall } from "../model/walls";
import { chips, controls, pick, row, slider, toggle } from "../ui/controls";
import { DEFAULT_ACCENT, DEFAULT_VIEW, HouseRenderer, viewOptions } from "../render/scene";
import type { CardOverlay, HomesliceCardConfig, Layer } from "./homeslice-card";
import type { SummaryConfig } from "../ha/summaries";
import { previewCard } from "../ha/preview";
import { cardsEditor, editCard, type CardsEditor } from "../ha/stack-editor";
import { popupId, type PopupOverride } from "./popup";
import { edgesFor, placedOver, withoutEdges, type Edges } from "./placement";

type View = NonNullable<HomesliceCardConfig["view"]>;


/** Entity types offered for a summary, with the icon their placeholder shows. */
const SUMMARY_TYPES: Record<string, string> = {
  light: "mdi:lightbulb",
  switch: "mdi:toggle-switch-variant",
  fan: "mdi:fan",
  cover: "mdi:window-shutter",
  lock: "mdi:lock",
  binary_sensor: "mdi:door",
  sensor: "mdi:thermometer",
  climate: "mdi:thermostat",
  media_player: "mdi:speaker",
};

/** Something placed on the card: a summary or another card, by its place in its list. */
interface Placeable {
  kind: "summaries" | "overlays";
  index: number;
  item: Edges;
}

/** Entity types with icons on the card, offered for `hide` (YAML takes any domain). */
const HIDE_TYPES = ["light", "lock", "binary_sensor", "sensor", "vacuum", "lawn_mower", "person"] as const;
const LAYERS: Layer[] = ["energy", "heating", "heatmap", "values", "presence", "climate"];
/** A list with one more or one less in it; none left: not written. */
const picked = <T,>(list: T[] = [], id: T, on: boolean) => {
  const next = on ? [...list, id] : list.filter((x) => x !== id);
  return next.length ? next : undefined;
};

/** A floor and its rooms to choose (`id`: how the card's `rooms:` names it). */
interface EditorFloor {
  id: string;
  name: string;
  rooms: EditorRoom[];
  named: (entry: string) => boolean;
}
/** A room to choose (`id`: how the card's `rooms:` names it). */
interface EditorRoom {
  id: string;
  name: string;
  level: string;
  room: Room;
  named: (entry: string) => boolean;
}

export class HomesliceCardEditor extends LitElement {
  static override properties = {
    _config: { state: true },
    _houses: { state: true },
    _error: { state: true },
    _placing: { state: true },
    _newCard: { state: true },
    _linked: { state: true },
    _floors: { state: true },
    _cardEditorMissing: { state: true },
    lovelace: { attribute: false },
  };

  private _hass?: Hass;
  private _config: HomesliceCardConfig = { type: "custom:homeslice-card" };
  private _houses: { id: string; name: string }[] = [];
  private _error = "";
  /** The house's rooms by floor, top floor first, to pick a card's rooms from (`id`: how `rooms:` names one). */
  private _floors: EditorFloor[] = [];
  private _cardEditorMissing = false;
  /** What the house names for its cards to show. */
  private _linked = { weather: false, snow_depth: false };
  private renderer?: HouseRenderer;
  private loaded = "";
  private drag: [number, number] | null = null;
  /** A summary or card being dragged: where it was grabbed and where it is (host coordinates). */
  private _placing: (Placeable & { pointer: number; dx: number; dy: number; x: number; y: number; w: number; startX: number; startY: number }) | null = null;
  /** The entity typed for a new tile card. */
  private _newCard = "";

  constructor() {
    super();
    // a grabbed placeholder follows the pointer anywhere over the editor
    this.addEventListener("pointermove", (e) => this.placeMove(e));
    this.addEventListener("pointerup", (e) => this.placeUp(e));
    this.addEventListener("pointercancel", () => (this._placing = null));
  }

  set hass(hass: Hass) {
    const first = !this._hass;
    this._hass = hass;
    signPhotosWith(hass);
    void loadLanguage(hass?.locale?.language).then((loaded) => loaded && this.requestUpdate());
    if (first) void this.loadHouses();
  }

  setConfig(config: HomesliceCardConfig) {
    this._config = config;
  }

  /** The dashboard (HA gives it to editors that have this): its card picker wants it. */
  lovelace?: unknown;

  private t(key: StringKey, vars?: Record<string, string | number>) {
    return localize(this._hass?.locale?.language, key, vars);
  }

  private get view(): View {
    return this._config.view ?? {};
  }

  /** Tells the dashboard about the new config (that's how card editors save). */
  private change(patch: Partial<HomesliceCardConfig>, view?: Partial<View>) {
    const config: HomesliceCardConfig = { ...this._config, ...patch };
    if (view) {
      const next: Record<string, unknown> = { ...this.view, ...view };
      for (const [k, v] of Object.entries(view)) if (v === undefined) delete next[k];
      config.view = next as View;
    }
    for (const [k, v] of Object.entries(patch)) if (v === undefined) delete (config as unknown as Record<string, unknown>)[k];
    this._config = config;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }

  private async loadHouses() {
    try {
      this._houses = await this._hass!.callWS<{ id: string; name: string }[]>({ type: "homeslice/houses" });
    } catch (e) {
      this._error = String((e as { message?: string }).message ?? e);
    }
  }

  protected override updated(changed: PropertyValues) {
    if (changed.has("_config") || changed.has("_houses")) void this.updatePreview();
    // (the card beside the editor gets the change a moment later, or is a new one)
    if (changed.has("_config") && this.previewing) for (const ms of [50, 500, 2000]) setTimeout(() => this.isConnected && this.preview(), ms);
    for (const [id, x] of this.cardEditors) {
      if (!x) continue;
      x.editor.hass = this._hass;
      x.editor.lovelace = this.lovelace;
      const cards = this._config.popups?.[id]?.cards ?? [];
      // (not after each of its own changes: it would lose its place)
      if (x.cards === JSON.stringify(cards)) continue;
      x.cards = JSON.stringify(cards);
      x.editor.setConfig({ type: "vertical-stack", cards });
    }
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    if (this.previewing) previewCard(this)?.previewPopup?.(null);
    this.renderer?.dispose();
    this.renderer = undefined;
    this.loaded = "";
  }

  private async updatePreview() {
    const canvas = this.renderRoot.querySelector("canvas") as HTMLCanvasElement | null;
    if (!canvas || !this._hass) return;
    if (!this.renderer) {
      try {
        this.renderer = new HouseRenderer(canvas);
        this.renderer.onChange = () => this.draw();
      } catch {
        return;
      }
    }
    const house = this._config.house ?? "home";
    const only = cardRooms(this._config.rooms).only ?? [];
    const key = `${house}|${only}|${JSON.stringify({ ...this.view, azimuth: 0, elevation: 0 })}`;
    if (this.loaded !== key) {
      this.loaded = key;
      try {
        const raw = await this._hass.callWS<unknown>({ type: "homeslice/model", house });
        const { house: h, issues } = expandHouse(raw);
        if (!h) return;
        const walls = new Map<string, Wall[]>();
        for (const l of h.levels) walls.set(l.id, deriveWalls(l, h.walls, issues));
        this._floors = this.roomsByFloor(h);
        this._linked = { weather: !!h.weather, snow_depth: !!h.snowDepth };
        const some = only.length ? onlyRooms(h, walls, only) : null;
        const found = some && some.missing.length < only.length;
        const shown = found ? some.house : h;
        this.renderer.setModel(this.view.show_outdoor === false ? clearedOutdoors(shown) : shown, found ? some.walls : walls, { ...viewOptions(this.view), ...(found ? { roof: false } : {}) });
        this._error = "";
      } catch (e) {
        this._error = String((e as { message?: string }).message ?? e);
        return;
      }
    }
    this.draw();
  }

  private roomsByFloor(house: House): EditorFloor[] {
    const ids = house.levels.flatMap((l) => l.rooms.map((r) => r.id));
    return [...house.levels].reverse().flatMap((l) => {
      const rooms = l.rooms
        // (a room in several parts is one here, by its main part)
        .filter((r) => r.kind !== "void" && !r.partOf)
        .map((r) => ({ id: ids.indexOf(r.id) === ids.lastIndexOf(r.id) ? r.id : `${l.id}/${r.id}`, name: (r.areaId && this._hass?.areas?.[r.areaId]?.name) || r.name || r.id, level: l.id, room: r, named: (entry: string) => names(l, r, entry) }));
      return rooms.length ? [{ name: (l.floorId && this._hass?.floors?.[l.floorId]?.name) || l.name, id: namesFloor(house, l, l.id) ? l.id : `${l.id}/*`, named: (entry: string) => namesFloor(house, l, entry), rooms }] : [];
    });
  }

  /** The rooms by floor: each on the card or not, and what its label shows of what the house has. */
  private renderRooms() {
    const { only, own } = cardRooms(this._config.rooms);
    const all = this._floors.flatMap((f) => f.rooms);
    const floors = this._floors.filter((f) => only?.some(f.named));
    const chosen = only ? this._floors.flatMap((f) => (floors.includes(f) ? f.rooms : f.rooms.filter((r) => only.some(r.named)))) : all;
    // entries of rooms the house doesn't have (any more): shown, so they can go
    const lost = (only ?? Object.keys(own)).filter((id) => !all.some((r) => r.named(id)) && !floors.some((f) => f.named(id)));
    const write = (rooms: EditorRoom[], next = own, keep = lost, whole = floors) => {
      // (a floor named stays one entry while all of it shows, beside its rooms with labels of their own)
      const ids = this._floors.flatMap((f) => {
        const on = f.rooms.filter((r) => rooms.includes(r));
        return whole.includes(f) && on.length === f.rooms.length ? [f.id, ...on.filter((r) => Object.keys(next[r.id] ?? {}).length).map((r) => r.id)] : on.map((r) => r.id);
      });
      ids.push(...keep);
      this.change({ rooms: writeCardRooms(rooms.length < all.length || (only && keep.length) ? ids : undefined, next) });
    };
    const kinds = Object.keys(VALUE_KINDS);
    const usual = this._config.values ?? ["temperature"];
    const oneRoom = (r: EditorRoom) => {
      const on = chosen.includes(r);
      const o = cardRoom(own, r.level, r.room.id);
      const values = o.values ?? usual;
      const set = (part: CardRoom) => {
        const { [r.id]: _, [`${r.level}/${r.room.id}`]: __, ...others } = own;
        const next = { ...o, ...part };
        // (what every label shows anyway isn't written down, unless both rooms of this id are told otherwise)
        const both = r.id !== r.room.id && !!own[r.room.id];
        if (next.name !== false && !both) delete next.name;
        if (next.values === undefined) delete next.values;
        if (next.values && !both && [...next.values].sort().join() === [...usual].sort().join()) delete next.values;
        write(chosen, { ...others, [r.id]: next }, lost);
      };
      const label = r.room.displayName ?? r.name;
      const parts = [
        { id: "name", name: label === r.name ? this.t("cardeditor.room_label_name") : `${this.t("cardeditor.room_label_name")}: ${label}`, on: o.name !== false },
        // only what something measures there
        ...kinds.filter((k) => this._hass && measures(this._hass, r.room, k)).map((k) => ({ id: k, name: this.t(`cardeditor.heatmap_${k}` as StringKey), on: values.includes(k) })),
      ];
      const said = on ? parts.filter((x) => x.on).map((x) => x.name).join(", ") || "—" : this.t("cardeditor.room_off");
      return html`<details class="one-room" data-one-room=${r.id}>
        <summary><span>${r.name}</span><span class="chosen">${said}</span></summary>
        <div>
          ${row(this.t("cardeditor.room_on"), toggle(on, (x) => write(all.filter((y) => (y === r ? x : chosen.includes(y)))), { id: "on", disabled: on && chosen.length === 1 }))}
          ${on
            ? html`<p class="hint">${this.t("cardeditor.room_label")}</p>
                ${chips(
                  parts,
                  (id, x) => set(id === "name" ? { name: x } : { values: kinds.filter((k) => (k === id ? x : values.includes(k))) }),
                  this.t("cardeditor.room_label"),
                )}
                ${o.name === false || o.values ? html`<button type="button" class="link" data-same=${r.id} @click=${() => set({ name: undefined, values: undefined })}>${this.t("cardeditor.room_same")}</button>` : nothing}`
            : nothing}
          ${chosen.length > 1 || !on ? html`<button type="button" class="link" data-only=${r.id} @click=${() => write([r])}>${this.t("cardeditor.room_only")}</button>` : nothing}
        </div>
      </details>`;
    };
    return html`<details class="section" data-section="rooms">
      <summary><ha-icon icon="mdi:floor-plan"></ha-icon>${this.t("cardeditor.rooms")}<span class="chosen">${only ? [...this._floors.flatMap((f) => (floors.includes(f) ? [f.name] : f.rooms.filter((r) => chosen.includes(r)).map((r) => r.name))), ...lost].join(", ") : this.t("cardeditor.rooms_all")}</span></summary>
      <div class="options">
        <p class="hint">${this.t("cardeditor.rooms_hint")}</p>
        <label
          >${this.t("cardeditor.room_labels")}
          <select data-room-labels @change=${(e: Event) => this.change({ room_labels: (e.target as HTMLSelectElement).value === "show" ? undefined : ((e.target as HTMLSelectElement).value as HomesliceCardConfig["room_labels"]) })}>
            ${(["show", "hide", "toggle"] as const).map((v) => html`<option value=${v} ?selected=${(this._config.room_labels ?? "show") === v}>${this.t(`cardeditor.room_labels_${v}`)}</option>`)}
          </select>
        </label>
        <p class="hint">${this.t("cardeditor.values")}</p>
        ${chips(
          // what some room measures (or the card asks for already)
          kinds
            .filter((k) => usual.includes(k) || all.some((r) => this._hass && measures(this._hass, r.room, k)))
            .map((k) => ({ id: k, name: this.t(`cardeditor.heatmap_${k}` as StringKey), on: usual.includes(k) })),
          (id, x) => {
            const next = kinds.filter((k) => (k === id ? x : usual.includes(k)));
            this.change({ values: next.join() === "temperature" ? undefined : next });
          },
          this.t("cardeditor.values"),
        )}
        ${only ? html`<button type="button" class="link" data-whole @click=${() => write(all, own, [])}>${this.t("cardeditor.rooms_whole")}</button>` : nothing}
        ${this._floors.map((f) => html`<div>
            <p class="hint">${f.name}</p>
            ${f.rooms.map(oneRoom)}
            ${this._floors.length > 1 && !(floors.includes(f) && chosen.length === f.rooms.length) ? html`<button type="button" class="link" data-only-floor=${f.id} @click=${() => write(f.rooms, own, [], [f])}>${this.t("cardeditor.floor_only")}</button>` : nothing}
          </div>`)}
        ${lost.length
          ? html`<div><p class="hint">${this.t("cardeditor.rooms_lost")}</p>
              ${lost.map((id) => {
                const { [id]: _, ...others } = own;
                return row(id, toggle(true, () => write(chosen, others, lost.filter((x) => x !== id)), { id: `lost:${id}` }));
              })}
            </div>`
          : nothing}
      </div>
    </details>`;
  }

  private draw() {
    const canvas = this.renderRoot.querySelector("canvas") as HTMLCanvasElement | null;
    if (!canvas || !this.renderer) return;
    const v = this.view;
    this.renderer.orientation = {
      azimuth: v.azimuth ?? DEFAULT_VIEW.azimuth,
      elevation: v.elevation ?? DEFAULT_VIEW.elevation,
      fov: (v.projection ?? DEFAULT_VIEW.projection) === "isometric" ? 3 : 40,
    };
    const { width, height } = canvas.getBoundingClientRect();
    if (width && height) this.renderer.render(width, height);
  }

  private onDown(e: PointerEvent) {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    this.drag = [e.clientX, e.clientY];
  }

  private onMove(e: PointerEvent) {
    if (!this.drag) return;
    const v = this.view;
    const azimuth = ((((v.azimuth ?? DEFAULT_VIEW.azimuth) - (e.clientX - this.drag[0]) * 0.35) % 360) + 360) % 360;
    const elevation = Math.max(5, Math.min(89, (v.elevation ?? DEFAULT_VIEW.elevation) + (e.clientY - this.drag[1]) * 0.25));
    this.drag = [e.clientX, e.clientY];
    // live in the little preview; the dashboard hears about it when the drag ends
    this._config = { ...this._config, view: { ...v, azimuth: Math.round(azimuth), elevation: Math.round(elevation) } };
  }

  private onUp() {
    if (!this.drag) return;
    this.drag = null;
    this.change({}, { azimuth: this.view.azimuth, elevation: this.view.elevation });
  }

  // ----- summaries and cards on the card: placed by dragging them in the preview -----

  private placeables(): Placeable[] {
    return [
      ...(this._config.summaries ?? []).map((item, index) => ({ kind: "summaries" as const, index, item })),
      ...(this._config.overlays ?? []).map((item, index) => ({ kind: "overlays" as const, index, item })),
    ];
  }

  private typeName(type: string) {
    return type in SUMMARY_TYPES ? this.t(`card.summary_type_${type}` as StringKey) : type;
  }

  /** What a placeholder says: "Lights · per room", or a card's entity or type. */
  private placeName(p: Placeable) {
    if (p.kind === "summaries") {
      const s = p.item as SummaryConfig;
      const type = s.type ?? "light";
      return `${s.name ?? this.typeName(type)} · ${this.t(`cardeditor.summary_show_${s.show ?? (type === "light" ? "rooms" : "entities")}`)}`;
    }
    const card = (p.item as CardOverlay).card;
    const entity = typeof card.entity === "string" ? card.entity : undefined;
    return entity ? (entityName(this._hass, this._hass?.states[entity]) ?? entity) : String(card.type);
  }

  private placeIcon(p: Placeable) {
    return p.kind === "summaries" ? (SUMMARY_TYPES[(p.item as SummaryConfig).type ?? "light"] ?? "mdi:circle-outline") : "mdi:card-outline";
  }

  private renderPlace(p: Placeable, over: boolean) {
    const style = over ? (["top", "left", "right", "bottom"] as const).filter((k) => p.item[k] !== undefined).map((k) => `${k}:${p.item[k]}`).join(";") : "";
    const dragging = this._placing?.kind === p.kind && this._placing.index === p.index;
    return html`<div class="place ${dragging ? "dragging" : ""}" data-place="${p.kind}:${p.index}" style=${style} title=${this.t("cardeditor.on_card_hint")} @pointerdown=${(e: PointerEvent) => this.placeDown(e, p)}>
      <ha-icon icon=${this.placeIcon(p)}></ha-icon><span>${this.placeName(p)}</span>
    </div>`;
  }

  private placeDown(e: PointerEvent, p: Placeable) {
    // the placeholder, not the camera under it
    e.stopPropagation();
    e.preventDefault();
    const host = this.getBoundingClientRect();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    this.setPointerCapture(e.pointerId);
    this._placing = { ...p, pointer: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, x: r.left - host.left, y: r.top - host.top, w: r.width, startX: e.clientX, startY: e.clientY };
  }

  private placeMove(e: PointerEvent) {
    const g = this._placing;
    if (!g || g.pointer !== e.pointerId) return;
    const host = this.getBoundingClientRect();
    this._placing = { ...g, x: e.clientX - host.left - g.dx, y: e.clientY - host.top - g.dy };
  }

  /** Dropped on the preview: there, from the nearest edges; on the box below it: under the house. */
  private placeUp(e: PointerEvent) {
    const g = this._placing;
    if (!g || g.pointer !== e.pointerId) return;
    this._placing = null;
    // a click, not a drag
    if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < 4) return;
    const inside = (r: DOMRect | undefined, x: number, y: number) => !!r && r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    const preview = this.renderRoot.querySelector(".preview")?.getBoundingClientRect();
    const tray = this.renderRoot.querySelector(".tray")?.getBoundingClientRect();
    const box = this.renderRoot.querySelector<HTMLElement>(".place.ghost")?.getBoundingClientRect();
    const x0 = e.clientX - g.dx;
    const y0 = e.clientY - g.dy;
    const x1 = x0 + (box?.width ?? g.w);
    const y1 = y0 + (box?.height ?? 28);
    let next: Edges | null = null;
    if (inside(tray, e.clientX, e.clientY)) next = withoutEdges(g.item);
    else if (preview && inside(preview, (x0 + x1) / 2, (y0 + y1) / 2))
      next = { ...withoutEdges(g.item), ...edgesFor({ x0: x0 - preview.left, y0: y0 - preview.top, x1: x1 - preview.left, y1: y1 - preview.top }, preview) };
    if (!next) return;
    const list = [...((this._config[g.kind] ?? []) as Edges[])];
    list[g.index] = next;
    this.change({ [g.kind]: list } as Partial<HomesliceCardConfig>);
  }

  private renderOnCard() {
    const summaries = this._config.summaries ?? [];
    const overlays = this._config.overlays ?? [];
    const setSummary = (i: number, patch: Partial<SummaryConfig>) => {
      const list = summaries.map((s, j) => (j === i ? { ...s, ...patch } : s));
      for (const [k, v] of Object.entries(patch)) if (v === undefined) delete (list[i] as Record<string, unknown>)[k];
      this.change({ summaries: list });
    };
    const below = this.placeables().filter((p) => !placedOver(p.item));
    const g = this._placing;
    return html`<div class="on-card">
      ${summaries.length || overlays.length ? html`<p class="hint">${this.t("cardeditor.on_card_hint")}</p>` : nothing}
      <div class="tray">
        <span class="tray-name">${this.t("cardeditor.below")}</span>
        ${below.map((p) => this.renderPlace(p, false))}
      </div>
      ${summaries.map((s, i) => {
        const type = s.type ?? "light";
        const show = s.show ?? (type === "light" ? "rooms" : "entities");
        return html`<div class="placed summary" data-summary-row=${i}>
          <select aria-label=${this.t("cardeditor.summary_type")} @change=${(e: Event) => setSummary(i, { type: (e.target as HTMLSelectElement).value, show: undefined })}>
            ${Object.keys(SUMMARY_TYPES).map((t) => html`<option value=${t} ?selected=${t === type}>${this.typeName(t)}</option>`)}
          </select>
          <select aria-label=${this.t("cardeditor.summary_show")} @change=${(e: Event) => {
            const value = (e.target as HTMLSelectElement).value as SummaryConfig["show"];
            setSummary(i, { show: value === (type === "light" ? "rooms" : "entities") ? undefined : value });
          }}>
            ${(["rooms", "entities", "count"] as const).map((v) => html`<option value=${v} ?selected=${v === show}>${this.t(`cardeditor.summary_show_${v}`)}</option>`)}
          </select>
          <select aria-label=${this.t("cardeditor.summary_style")} @change=${(e: Event) => setSummary(i, { style: (e.target as HTMLSelectElement).value === "icons" ? "icons" : undefined })}>
            ${(["badges", "icons"] as const).map((v) => html`<option value=${v} ?selected=${(s.style ?? "badges") === v}>${this.t(`cardeditor.summary_style_${v}`)}</option>`)}
          </select>
          <select aria-label=${this.t("cardeditor.summary_scope")} data-summary-scope @change=${(e: Event) => setSummary(i, { scope: (e.target as HTMLSelectElement).value === "house" ? "house" : undefined })}>
            ${(["floor", "house"] as const).map((v) => html`<option value=${v} ?selected=${(s.scope ?? "floor") === v}>${this.t(`cardeditor.summary_scope_${v}`)}</option>`)}
          </select>
          <button class="remove" title=${this.t("cardeditor.remove")} aria-label=${this.t("cardeditor.remove")} @click=${() => this.change({ summaries: summaries.filter((_, j) => j !== i).length ? summaries.filter((_, j) => j !== i) : undefined })}>
            <ha-icon icon="mdi:close"></ha-icon>
          </button>
        </div>`;
      })}
      ${overlays.map(
        (o, i) => html`<div class="placed card" data-card-row=${i}>
          <span class="card-name"><ha-icon icon="mdi:card-outline"></ha-icon>${this.placeName({ kind: "overlays", index: i, item: o })}</span>
          <button class="remove" title=${this.t("cardeditor.remove")} aria-label=${this.t("cardeditor.remove")} @click=${() => this.change({ overlays: overlays.filter((_, j) => j !== i).length ? overlays.filter((_, j) => j !== i) : undefined })}>
            <ha-icon icon="mdi:close"></ha-icon>
          </button>
        </div>`,
      )}
      <div class="add">
        <button class="add-summary" @click=${() => this.change({ summaries: [...summaries, { type: "light" }] })}><ha-icon icon="mdi:plus"></ha-icon>${this.t("cardeditor.add_summary")}</button>
        <span class="add-card">
          <input
            list="homeslice-entities"
            placeholder=${this.t("cardeditor.card_entity")}
            aria-label=${this.t("cardeditor.card_entity")}
            .value=${this._newCard}
            @input=${(e: Event) => (this._newCard = (e.target as HTMLInputElement).value.trim())}
          />
          <datalist id="homeslice-entities">${Object.keys(this._hass?.states ?? {}).sort().map((id) => html`<option value=${id}></option>`)}</datalist>
          <button
            ?disabled=${!this._hass?.states[this._newCard]}
            @click=${() => {
              // a tile card, Home Assistant's own, below the house until it is dragged somewhere
              this.change({ overlays: [...overlays, { card: { type: "tile", entity: this._newCard } }] });
              this._newCard = "";
            }}
          >
            <ha-icon icon="mdi:plus"></ha-icon>${this.t("cardeditor.add_card")}
          </button>
        </span>
      </div>
      ${g ? html`<div class="place ghost" style="left:${g.x}px;top:${g.y}px"><ha-icon icon=${this.placeIcon(g)}></ha-icon><span>${this.placeName(g)}</span></div>` : nothing}
    </div>`;
  }

  /** A group of options under a heading that opens it (closed at first: the list is long). */
  /** The card's `controls:`: each group with its corner, its layout and what is in it. */
  private renderControlGroups(groups: ControlGroup[]) {
    const set = (next: ControlGroup[]) => this.change({ controls: next });
    const patch = (i: number, p: Partial<ControlGroup>) => set(groups.map((g, j) => (j === i ? (JSON.parse(JSON.stringify({ ...g, ...p })) as ControlGroup) : g)));
    const names: Record<Tool | "floors" | "rooms" | "modes" | "looks", string> = {
      floors: this.t("cardeditor.control_floors"),
      rooms: this.t("cardeditor.control_rooms"),
      modes: this.t("cardeditor.control_modes"),
      looks: this.t("cardeditor.control_looks"),
      all_off: this.t("card.all_off"),
      menu: this.t("card.menu"),
      walk: this.t("card.walk"),
      time_travel: this.t("card.time_travel"),
      layers: this.t("card.layers"),
      roof: this.t("card.roof_toggle"),
      labels: this.t("card.labels_toggle"),
      turn: this.t("cardeditor.control_turn"),
    };
    const entity = (id: string) => (this._hass && entityName(this._hass, this._hass.states[id])) || id;
    const is = (id: string) => (c: Control) => (isEntity(c) ? c.entity === id : isPreset(c) ? JSON.stringify(c) === id : isFloors(c) ? id === "floors" : isRooms(c) ? id === "rooms" : modesOf(c) ? id === "modes" : looksOf(c) ? id === "looks" : c === id);
    // what this house and card can offer (and what is asked for already)
    const offered = (["floors", "rooms", "modes", "looks", ...TOOLS] as const).filter((x) => groups.some((g) => g.items.some(is(x))) || (x === "floors" ? this._floors.length > 1 : x === "turn" ? this._config.interactive === true : true));
    const place = (p: ReturnType<typeof positionOf>) => this.t(p === "below" ? "cardeditor.controls_below" : `cardeditor.controls_corner_${p}`);
    const select = (label: string, id: string, value: string, options: [string, string][], change: (v: string) => void) =>
      html`<label
        >${label}
        <select data-group-field=${id} @change=${(e: Event) => change((e.target as HTMLSelectElement).value)}>
          ${options.map(([v, name]) => html`<option value=${v} ?selected=${v === value}>${name}</option>`)}
        </select>
      </label>`;
    return html`<p class="hint">${this.t("cardeditor.controls_hint")}</p>
      ${groups.map((g, i) => {
        // entities, and buttons of one's own (written in YAML)
        const entities = g.items.flatMap((c) =>
          isEntity(c) ? [{ id: c.entity, name: c.name ?? entity(c.entity), on: true }] : isPreset(c) ? [{ id: JSON.stringify(c), name: c.name ?? [typeof c.popup === "object" ? c.popup.name : c.popup && (this._config.popups?.[c.popup]?.name ?? c.popup), c.room, c.level, c.mode, c.look].filter(Boolean).join(" · "), on: true }] : [],
        );
        // popups of one's own that no button here opens yet
        const closed = Object.entries(this._config.popups ?? {}).flatMap(([id, p]) => (this.popupRoom(id) || g.items.some((c) => isPreset(c) && c.popup === id) ? [] : [{ id: JSON.stringify({ popup: id }), name: p.name ?? id, on: false }]));
        const rooms = g.items.find(isRooms);
        const of = (["modes", "looks"] as const).filter((x) => g.items.some(is(x)));
        // a tile has what there is to read, and buttons below it; written as one list where that says it all
        const ofRooms: Rooms = typeof rooms === "object" ? rooms : { rooms: "all" };
        const without = rooms ? excluded(rooms) : [];
        const given = rooms && buttonsOf(rooms);
        const apart = isTiles(g) || !!given;
        const shows = showOf(ofRooms.show, given);
        const below = (x: unknown) => x === "cover" || x === "light";
        const reads: readonly RoomShow[] = apart && !given ? shows.filter((x) => !below(x)) : shows;
        const presses: readonly SmallButton[] = given ?? shows.filter((x): x is "cover" | "light" => below(x));
        const setRooms = (read: readonly RoomShow[], press: readonly SmallButton[], named = ofRooms.rooms, but = without) => {
          const written = apart && (read.some(below) || !press.every(below));
          const show = written ? read : [...read, ...(apart ? (press as RoomShow[]) : [])];
          const next: Rooms = { rooms: named, ...(but.length ? { exclude: but } : {}), ...(show.join() !== showOf(undefined, written ? press : undefined).join() ? { show: [...show] } : {}), ...(written ? { buttons: [...press] } : {}) };
          patch(i, { items: g.items.map((c) => (c === rooms ? (next.rooms === "all" && Object.keys(next).length === 1 ? "rooms" : next) : c)) });
        };
        // (what is added goes where it usually is, in an order of one's own to the end)
        const switched = <T,>(list: readonly T[], all: readonly T[], x: T, on: boolean) => {
          const usual = (some: readonly T[]) => all.filter((y) => some.includes(y));
          return !on ? list.filter((y) => y !== x) : list.join() === usual(list).join() ? usual([...list, x]) : [...list, x];
        };
        const chosen = [...offered.filter((x) => g.items.some(is(x))).map((x) => names[x]), ...entities.map((x) => x.name)];
        return html`<details class="one-room" data-control-group=${i}>
          <summary><span>${place(positionOf(g))}</span><span class="chosen">${chosen.join(", ") || "—"}</span></summary>
          <div>
            ${select(this.t("cardeditor.controls_place"), "position", positionOf(g), POSITIONS.map((v) => [v, place(v)]), (v) => patch(i, { position: v === "top_left" ? undefined : (v as ControlGroup["position"]) }))}
            ${select(this.t("cardeditor.controls_layout"), "layout", g.layout ?? "auto", LAYOUTS.map((v) => [v, this.t(`cardeditor.controls_layout_${v}`)]), (v) => patch(i, { layout: v === "auto" ? undefined : (v as ControlGroup["layout"]), ...(v === "grid" ? {} : { columns: undefined }) }))}
            ${g.layout === "grid"
              ? html`<label
                  >${this.t("cardeditor.controls_columns")}
                  <input
                    type="number"
                    min="1"
                    max="12"
                    data-group-columns
                    placeholder=${this.t("cardeditor.controls_layout_auto")}
                    .value=${String(g.columns ?? "")}
                    @change=${(e: Event) => patch(i, { columns: Math.floor(Number((e.target as HTMLInputElement).value)) || undefined })}
                  />
                </label>`
              : nothing}
            ${layoutOf(g) !== "dropdown"
              ? select(this.t("cardeditor.summary_style"), "style", g.style ?? "badges", STYLES.map((v) => [v, this.t(`cardeditor.controls_style_${v}`)]), (v) => patch(i, { style: v === "badges" ? undefined : (v as ControlGroup["style"]) }))
              : nothing}
            ${chips([...offered.map((x) => ({ id: x as string, name: names[x], on: g.items.some(is(x)) })), ...entities, ...closed], (id, on) => patch(i, { items: on ? [...g.items, id.startsWith("{") ? (JSON.parse(id) as Control) : (id as Tool)] : g.items.filter((c) => !is(id)(c)) }), this.t("cardeditor.controls_corner"))}
            ${rooms
              ? html`<p class="hint">${this.t("cardeditor.rooms_which")}</p>
                  ${chips(
                    this._floors.flatMap((f) => f.rooms).map((r) => ({ id: `room:${r.id}`, name: r.name, on: (!Array.isArray(ofRooms.rooms) || ofRooms.rooms.some(r.named)) && !without.some(r.named) })),
                    (id, on) => {
                      const r = this._floors.flatMap((f) => f.rooms).find((x) => `room:${x.id}` === id)!;
                      const rest = (ids: string[]) => ids.filter((x) => !r.named(x));
                      // (all of them, but some: a room that comes later is there; a list of one's own stays one)
                      if (Array.isArray(ofRooms.rooms)) setRooms(reads, presses, on ? [...rest(ofRooms.rooms), r.id] : rest(ofRooms.rooms), rest(without));
                      else setRooms(reads, presses, "all", on ? rest(without) : [...without, r.id]);
                    },
                    this.t("cardeditor.rooms_which"),
                  )}`
              : nothing}
            ${rooms && g.layout !== "dropdown"
              ? html`<p class="hint">${this.t("cardeditor.rooms_show")}</p>
                  ${chips(
                    ROOM_SHOWS.map((x) => ({ id: `shows:${x}`, name: this.t(`cardeditor.room_${x}`), on: reads.includes(x) })),
                    (id, on) => setRooms(switched<RoomShow>(reads, ROOM_SHOWS, id.slice(6) as RoomShow, on), presses),
                    this.t("cardeditor.rooms_show"),
                  )}
                  ${apart
                    ? html`<p class="hint">${this.t("cardeditor.rooms_buttons")}</p>
                        ${chips(
                          ROOM_SWITCHES.map((x) => ({ id: `buttons:${x}`, name: this.t(`cardeditor.room_${x}`), on: presses.includes(x) })),
                          (id, on) => setRooms(reads, switched<SmallButton>(presses, ROOM_SWITCHES, id.slice(8) as RoomSwitch, on)),
                          this.t("cardeditor.rooms_buttons"),
                        )}`
                    : nothing}`
              : nothing}
            ${g.layout !== "dropdown" && (of.length || g.items.some(isFloors))
              ? row(this.t("cardeditor.controls_joined"), toggle(isJoined(g, of[0] ?? "floors"), (on) => patch(i, { joined: on === !!of.length ? undefined : on }), { id: "joined" }))
              : nothing}
            ${positionOf(g) !== "below" && groups.filter((x) => positionOf(x) === positionOf(g)).length > 1
              ? row(this.t("cardeditor.controls_own_line"), toggle(!!g.own_line, (on) => patch(i, { own_line: on || undefined }), { id: "own_line" }))
              : nothing}
            <input
              data-group-entity
              list="homeslice-entities"
              placeholder=${this.t("cardeditor.control_entity")}
              aria-label=${this.t("cardeditor.control_entity")}
              @change=${(e: Event) => {
                const field = e.target as HTMLInputElement;
                const id = field.value.trim();
                if (!this._hass?.states[id]) return;
                field.value = "";
                if (!g.items.some(is(id))) patch(i, { items: [...g.items, { entity: id }] });
              }}
            />
            <button type="button" class="link" data-remove-group @click=${() => set(groups.filter((_, j) => j !== i))}>${this.t("cardeditor.remove")}</button>
          </div>
        </details>`;
      })}
      ${groups.some((g) => g.items.some((c) => modesOf(c) || looksOf(c) || isPreset(c)))
        ? html`<label class="check"
            ><input type="checkbox" data-remember .checked=${this._config.remember === true} @change=${(e: Event) => this.change({ remember: (e.target as HTMLInputElement).checked || undefined })} />
            ${this.t("cardeditor.remember")}</label
          >`
        : nothing}
      <div class="row">
        <button type="button" class="link" data-add-group @click=${() => set([...groups, { position: "top_right", items: [] }])}>${this.t("cardeditor.controls_add")}</button>
        <button type="button" class="link" data-usual @click=${() => this.change({ controls: undefined })}>${this.t("cardeditor.controls_usual")}</button>
      </div>`;
  }

  // ----- popups: rooms' panels and popups of one's own -----

  /** HA's editor for the cards of each popup that is open here, and the cards it shows; null: there is none. */
  private cardEditors = new Map<string, { editor: CardsEditor; cards?: string } | null>();

  private async openCardEditor(id: string) {
    if (this.cardEditors.has(id)) return;
    this.cardEditors.set(id, null);
    const editor = await cardsEditor((cards) => {
      const x = this.cardEditors.get(id);
      if (x) x.cards = JSON.stringify(cards);
      this.setPopup(id, { cards });
    });
    if (editor && this._config.popups?.[id]) this.cardEditors.set(id, { editor });
    this._cardEditorMissing = !editor;
    this.requestUpdate();
  }

  /** The popup just added here: it opens. */
  private added = "";

  private addPopup(id: string, name?: string) {
    this.added = id;
    this.setPopup(id, { ...(name ? { name } : {}), cards: [] });
  }

  /** The popup opened last here: the card beside the editor shows it while it is open. */
  private worked = "";
  /** The card tapped or moved there last. */
  private picked = -1;
  private previewing = false;

  private onToggle = (e: Event) => {
    const details = e.target as HTMLDetailsElement;
    if (details.dataset?.popup && details.open) [this.worked, this.picked] = [details.dataset.popup, -1];
    if (details.dataset?.popup || details.dataset?.section === "popups") this.preview();
  };

  private preview() {
    const open = this.renderRoot.querySelector(`details[data-section="popups"][open] details[data-popup="${CSS.escape(this.worked)}"][open]`);
    if (!open && !this.previewing) return;
    this.previewing = !!open;
    const id = this.worked;
    const placing = {
      change: (cards: Record<string, unknown>[]) => this.setPopup(id, { cards }),
      pick: (index: number, tapped: boolean) => {
        this.picked = index;
        const x = this.cardEditors.get(id);
        // (after it has the cards in their new order)
        void this.updateComplete.then(() => {
          if (!x) return;
          editCard(x.editor, index);
          // (not after a move: on a phone the preview would be gone)
          if (tapped) x.editor.scrollIntoView({ block: "nearest" });
        });
        this.preview();
      },
    };
    previewCard(this)?.previewPopup?.(open ? id : null, placing, this.picked);
  }

  protected override firstUpdated() {
    // (it doesn't bubble)
    this.renderRoot.addEventListener("toggle", this.onToggle, true);
  }

  private setPopup(id: string, patch: Partial<PopupOverride> | null) {
    const { [id]: now, ...others } = this._config.popups ?? {};
    if (!patch) this.cardEditors.delete(id);
    // (where it was in the list)
    const next = patch ? { ...this._config.popups, [id]: JSON.parse(JSON.stringify({ ...now, ...patch })) as PopupOverride } : others;
    // (the buttons that opened one that is gone go with it)
    const opens = (c: Control) => isPreset(c) && c.popup === id;
    const buttons = !patch && !this.popupRoom(id) && this._config.controls?.some((g) => g.items?.some(opens));
    this.change({ popups: Object.keys(next).length ? next : undefined, ...(buttons ? { controls: this._config.controls!.map((g) => ({ ...g, items: g.items.filter((c) => !opens(c)) })) } : {}) });
  }

  /** The room whose panel an entry of `popups:` is about; else it is one of one's own. */
  private popupRoom(id: string) {
    return this._floors.flatMap((f) => f.rooms).find((r) => r.room.id === id || r.room.areaId === id);
  }

  private renderPopups() {
    const popups = this._config.popups ?? {};
    const free = this._floors.flatMap((f) => f.rooms).filter((r) => !Object.keys(popups).some((id) => this.popupRoom(id) === r));
    // (a room's id where only one has it, else its area)
    const idOf = (r: EditorRoom) => (r.id.includes("/") ? (r.room.areaId ?? r.room.id) : r.id);
    const number = (label: string, field: "columns" | "width", id: string, p: PopupOverride, placeholder: string) =>
      html`<label
        >${label}
        <input type="number" min="1" data-popup-field=${field} placeholder=${placeholder} .value=${String(p[field] ?? "")} @change=${(e: Event) => this.setPopup(id, { [field]: Math.floor(Number((e.target as HTMLInputElement).value)) || undefined })} />
      </label>`;
    return html`<p class="hint">${this.t("cardeditor.popups_hint")}</p>
      ${Object.entries(popups).map(([id, p]) => {
        const room = this.popupRoom(id);
        const editor = this.cardEditors.get(id)?.editor;
        return html`<details class="one-room" data-popup=${id} ?open=${id === this.added} @toggle=${(e: Event) => (e.target as HTMLDetailsElement).open && void this.openCardEditor(id)}>
          <summary><span>${room?.name ?? p.name ?? id}</span><span class="chosen">${this.t("cardeditor.popup_cards", { count: p.cards?.length ?? 0 })}</span></summary>
          <div>
            ${room
              ? html`<label
                    >${this.t("cardeditor.popup_mode")}
                    <select data-popup-field="mode" @change=${(e: Event) => this.setPopup(id, { mode: (e.target as HTMLSelectElement).value === "replace" ? "replace" : undefined })}>
                      ${(["extend", "replace"] as const).map((v) => html`<option value=${v} ?selected=${(p.mode ?? "extend") === v}>${this.t(`cardeditor.popup_mode_${v}`)}</option>`)}
                    </select>
                  </label>
                  ${row(this.t("cardeditor.popup_temperature"), toggle(p.temperature !== false, (on) => this.setPopup(id, { temperature: on ? undefined : false }), { id: "temperature" }))}`
              : html`<label
                    >${this.t("cardeditor.popup_name")}
                    <input data-popup-field="name" placeholder=${id} .value=${p.name ?? ""} @change=${(e: Event) => this.setPopup(id, { name: (e.target as HTMLInputElement).value.trim() || undefined })} />
                  </label>
                  <p class="hint">${this.t("cardeditor.popup_open", { id })}</p>`}
            ${number(this.t("cardeditor.controls_columns"), "columns", id, p, this.t("cardeditor.controls_layout_auto"))}
            ${number(this.t("cardeditor.popup_width"), "width", id, p, "1100")}
            ${editor && p.cards?.length ? html`<p class="hint">${this.t("cardeditor.popup_place")}</p>` : nothing}
            ${editor ? html`<div class="popup-cards">${editor}</div>` : this._cardEditorMissing ? html`<p class="hint">${this.t("cardeditor.popup_yaml")}</p>` : nothing}
            <button type="button" class="link" data-remove-popup @click=${() => this.setPopup(id, null)}>${this.t("cardeditor.remove")}</button>
          </div>
        </details>`;
      })}
      <label
        >${this.t("cardeditor.popup_add_room")}
        <select
          data-add-popup="room"
          @change=${(e: Event) => {
            const select = e.target as HTMLSelectElement;
            const r = free.find((x) => x.id === select.value);
            select.value = "";
            if (r) this.addPopup(idOf(r));
          }}
        >
          <option value="" selected>${this.t("cardeditor.popup_choose")}</option>
          ${free.map((r) => html`<option value=${r.id}>${r.name}</option>`)}
        </select>
      </label>
      <label
        >${this.t("cardeditor.popup_add_own")}
        <input
          data-add-popup="own"
          placeholder=${this.t("cardeditor.popup_name")}
          @change=${(e: Event) => {
            const field = e.target as HTMLInputElement;
            const name = field.value.trim();
            field.value = "";
            if (!name) return;
            const id = popupId(name, [...Object.keys(popups), ...this._floors.flatMap((f) => f.rooms.flatMap((r) => [r.room.id, r.room.areaId ?? ""]))]);
            this.addPopup(id, name !== id ? name : undefined);
          }}
        />
      </label>`;
  }

  private section(name: "view" | "cards" | "house" | "light" | "weather" | "labels" | "overlays" | "controls" | "popups" | "kiosk", icon: string, options: TemplateResult, open = false) {
    return html`<details class="section" data-section=${name} ?open=${open}>
      <summary><ha-icon icon=${icon}></ha-icon>${this.t(`cardeditor.section_${name}`)}</summary>
      <div class="options">${options}</div>
    </details>`;
  }

  protected override render() {
    const v = this.view;
    const houses = this._houses;
    // what the house names (or this card itself, in YAML): on or off; nothing named, greyed out
    const linked = (key: "weather" | "snow_depth") => {
      const missing = !this._config[key] && !this._linked[key];
      return row(this.t(`cardeditor.${key}`), toggle(!!this._config[key], (on) => this.change({ [key]: on || undefined }), { id: key, disabled: missing }), missing ? this.t("cardeditor.link_in_house") : undefined);
    };
    // (just 0 is the middle too)
    const offset: [number, number] | null = Array.isArray(v.offset) ? [v.offset[0] ?? 0, v.offset[1] ?? 0] : v.offset === 0 ? [0, 0] : null;
    const turned = { one: planTurn(this._config.plan_turn, "one"), all: planTurn(this._config.plan_turn, "all") };
    const apart = typeof this._config.plan_turn === "object";
    const turns = (chosen: PlanTurn | null) => ([0, 90, 180, 270] as const).map((d) => html`<option value=${d} ?selected=${chosen === d}>${this.t(`cardeditor.plan_turn_${d}`)}</option>`);
    // (the card is a plan, or a button on it shows one)
    const plan = this._config.mode === "plan" || (this._config.controls ?? []).some((g) => (g?.items ?? []).some((c) => modesOf(c)?.includes("plan") || (isPreset(c) && c.mode === "plan")));
    return html`
      ${this._error ? html`<div class="error">${this._error}</div>` : nothing}
      ${this.section("view", "mdi:cube-outline", html`
      ${houses.length > 1 || !houses.some((h) => h.id === (this._config.house ?? "home"))
        ? html`<label
            >${this.t("cardeditor.house")}
            <select @change=${(e: Event) => this.change({ house: (e.target as HTMLSelectElement).value })}>
              ${houses.map((h) => html`<option value=${h.id} ?selected=${h.id === (this._config.house ?? "home")}>${h.name}</option>`)}
            </select>
          </label>`
        : nothing}
      <label
        >${this.t("cardeditor.mode")}
        <select @change=${(e: Event) => {
          const mode = (e.target as HTMLSelectElement).value;
          this.change({ mode: mode === "plan" || mode === "tilted" || mode === "side" ? mode : undefined });
        }}>
          <option value="3d" ?selected=${!this._config.mode || this._config.mode === "3d"}>${this.t("cardeditor.mode_3d")}</option>
          <option value="tilted" ?selected=${this._config.mode === "tilted"}>${this.t("cardeditor.mode_tilted")}</option>
          <option value="plan" ?selected=${this._config.mode === "plan"}>${this.t("cardeditor.mode_plan")}</option>
          <option value="side" ?selected=${this._config.mode === "side"}>${this.t("cardeditor.mode_side")}</option>
        </select>
      </label>
      <label class="check" ?hidden=${!plan}
        ><input type="checkbox" .checked=${this._config.floors === "all"} @change=${(e: Event) => this.change({ floors: (e.target as HTMLInputElement).checked ? "all" : undefined })} />
        ${this.t("cardeditor.floors_all")}</label
      >
      <label ?hidden=${!plan}
        >${this.t("cardeditor.plan_turn")}
        <select data-plan-turn @change=${(e: Event) => {
          const one = Number((e.target as HTMLSelectElement).value) as PlanTurn;
          this.change({ plan_turn: apart ? { ...turned, one } : one || undefined });
        }}>
          ${turns(turned.one)}
        </select>
      </label>
      <label ?hidden=${!plan}
        >${this.t("cardeditor.plan_turn_all")}
        <select data-plan-turn-all @change=${(e: Event) => {
          const { value } = e.target as HTMLSelectElement;
          this.change({ plan_turn: value ? { ...turned, all: Number(value) as PlanTurn } : turned.one || undefined });
        }}>
          <option value="" ?selected=${!apart}>${this.t("cardeditor.plan_turn_same")}</option>
          ${turns(apart ? turned.all : null)}
        </select>
      </label>
      <!-- a plan has no camera angle, floor gap or roof (kept in the page: the preview needs its canvas) -->
      <div class="three-d" ?hidden=${this._config.mode === "plan"}>
      <div class="preview">
        <canvas @pointerdown=${this.onDown} @pointermove=${this.onMove} @pointerup=${this.onUp} @pointercancel=${this.onUp}></canvas>
        ${this.placeables().filter((p) => placedOver(p.item)).map((p) => this.renderPlace(p, true))}
        <div class="readout">
          ${this.t("cardeditor.angle", { azimuth: v.azimuth ?? DEFAULT_VIEW.azimuth, elevation: v.elevation ?? DEFAULT_VIEW.elevation })}
        </div>
      </div>
      <p class="hint">${this.t("cardeditor.turn_hint")}</p>
      <div class="row">
        <label
          >${this.t("cardeditor.projection")}
          <select @change=${(e: Event) => this.change({}, { projection: (e.target as HTMLSelectElement).value as View["projection"] })}>
            <option value="isometric" ?selected=${(v.projection ?? "isometric") === "isometric"}>${this.t("cardeditor.isometric")}</option>
            <option value="perspective" ?selected=${v.projection === "perspective"}>${this.t("cardeditor.perspective")}</option>
          </select>
        </label>
        <label
          >${this.t("cardeditor.explode")}
          <input
            type="number"
            min="0"
            max="10"
            step="0.1"
            .value=${String(v.explode ?? DEFAULT_VIEW.explode)}
            @change=${(e: Event) => {
              const n = Number((e.target as HTMLInputElement).value);
              if (n >= 0) this.change({}, { explode: n === DEFAULT_VIEW.explode ? undefined : n });
            }}
          />
        </label>
      </div>
      </div>
      `, true)}
      ${this.section("cards", "mdi:card-plus-outline", this.renderOnCard(), true)}
      ${this.renderRooms()}
      ${this.section("house", "mdi:home-outline", html`
        <label
          >${this.t("cardeditor.roof_mode")}
          <select data-roof @change=${(e: Event) => this.change({ roof: ((e.target as HTMLSelectElement).value || undefined) as HomesliceCardConfig["roof"] })}>
            ${(["", "show", "hide", "toggle", "toggle_hidden"] as const).map((v) => html`<option value=${v} ?selected=${(this._config.roof ?? "") === v}>${this.t(`cardeditor.roof_mode_${v || "default"}`)}</option>`)}
          </select>
        </label>
        <label ?hidden=${this._config.mode === "plan" || this._config.mode === "side"}
          >${this.t("cardeditor.cut_walls")}
          <select data-cut-walls @change=${(e: Event) => {
            const walls = (e.target as HTMLSelectElement).value as View["cut_walls"];
            this.change({}, { cut_walls: walls === "front" ? undefined : walls });
          }}>
            ${(["front", "none", "all"] as const).map((x) => html`<option value=${x} ?selected=${(v.cut_walls ?? "front") === x}>${this.t(`cardeditor.cut_walls_${x}`)}</option>`)}
          </select>
        </label>
        <label
          >${this.t("cardeditor.offset")}
          <select data-offset @change=${(e: Event) => this.change({}, { offset: (e.target as HTMLSelectElement).value === "own" ? [0, 0] : undefined })}>
            <option value="auto" ?selected=${!offset}>${this.t("cardeditor.offset_auto")}</option>
            <option value="own" ?selected=${!!offset}>${this.t("cardeditor.offset_own")}</option>
          </select>
        </label>
        ${offset
          ? html`<div class="row">
              ${([0, 1] as const).map(
                (i) => html`<label
                  >${this.t(i ? "cardeditor.offset_down" : "cardeditor.offset_right")}
                  <input type="number" min="-50" max="50" step="1" data-offset-by=${i} .value=${String(offset[i])} @change=${(e: Event) => {
                    const at: [number, number] = [...offset];
                    at[i] = Number((e.target as HTMLInputElement).value) || 0;
                    this.change({}, { offset: at });
                  }} />
                </label>`,
              )}
            </div>`
          : nothing}
        <label class="check" ?hidden=${this._config.mode === "plan" || !!this._config.roof}
          ><input type="checkbox" .checked=${!!v.roof} @change=${(e: Event) => this.change({}, { roof: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.roof")}</label
        >
        <label class="check"
          ><input type="checkbox" .checked=${v.show_outdoor !== false} @change=${(e: Event) => this.change({}, { show_outdoor: (e.target as HTMLInputElement).checked ? undefined : false })} />
          ${this.t("cardeditor.outdoor")}</label
        >
        <label class="check"
          ><input type="checkbox" .checked=${v.furniture !== "simple"} @change=${(e: Event) => this.change({}, { furniture: (e.target as HTMLInputElement).checked ? undefined : "simple" })} />
          ${this.t("cardeditor.furniture")}</label
        >
        <label
          >${this.t("cardeditor.quality")}
          <select @change=${(e: Event) => {
            const q = (e.target as HTMLSelectElement).value;
            this.change({ quality: q === "auto" ? undefined : (q as "high" | "low") });
          }}>
            ${(["auto", "high", "low"] as const).map((q) => html`<option value=${q} ?selected=${(this._config.quality ?? "auto") === q}>${this.t(`cardeditor.quality_${q}`)}</option>`)}
          </select>
        </label>
      `)}
      ${this.section("light", "mdi:lightbulb-outline", html`
        <label
          >${this.t("cardeditor.look")}
          <select @change=${(e: Event) => {
            const look = (e.target as HTMLSelectElement).value;
            this.change({ look: look === "day" ? undefined : (look as HomesliceCardConfig["look"]) });
          }}>
            ${(["day", "night", "auto", "white", "blueprint"] as const).map((l) => html`<option value=${l} ?selected=${(this._config.look ?? "day") === l}>${this.t(`cardeditor.look_${l}`)}</option>`)}
          </select>
        </label>
        <label ?hidden=${["day", "white"].includes(this._config.look ?? "day")}
          >${this.t("cardeditor.accent")}
          <input type="color" .value=${this._config.accent ?? DEFAULT_ACCENT} @change=${(e: Event) => {
            const accent = (e.target as HTMLInputElement).value;
            this.change({ accent: accent === DEFAULT_ACCENT ? undefined : accent });
          }} />
        </label>
        ${row(this.t("cardeditor.sun"), toggle(this._config.sun !== false, (on) => this.change({ sun: on ? undefined : false }), { id: "sun", disabled: !this._hass?.states["sun.sun"] }))}
        ${(["lamp_brightness", "sun_brightness"] as const).map((key) => {
          const value = this._config[key] ?? 1;
          return slider(this.t(`cardeditor.${key}`), value, 1, html`<input type="range" data-brightness=${key} min="0.1" max="2.5" step="0.1" .value=${String(value)} @input=${(e: Event) => {
            const v = Number((e.target as HTMLInputElement).value);
            this.change({ [key]: v === 1 ? undefined : v });
          }} />`);
        })}
        <label class="check"
          ><input type="checkbox" .checked=${this._config.lux === true} @change=${(e: Event) => this.change({ lux: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.lux")}</label
        >
      `)}
      ${this.section("weather", "mdi:weather-partly-cloudy", html`
        ${linked("weather")}
        ${row(this.t("cardeditor.weather_effects"), toggle(!!this._config.weather && this._config.weather_effects !== false, (on) => this.change({ weather_effects: on ? undefined : false }), { id: "weather_effects", disabled: !this._config.weather }))}
        ${linked("snow_depth")}
        ${row(this.t("cardeditor.sun_path"), toggle(!!this._config.sun_path, (on) => this.change({ sun_path: on || undefined }), { id: "sun_path", disabled: this._hass?.config?.latitude === undefined }))}
      `)}
      ${this.section("labels", "mdi:label-outline", html`
        <label
          >${this.t("cardeditor.lamp_style")}
          <select @change=${(e: Event) => this.change({ lamp_style: (e.target as HTMLSelectElement).value === "circle" ? "circle" : undefined })}>
            ${(["icon", "circle"] as const).map((v) => html`<option value=${v} ?selected=${(this._config.lamp_style ?? "icon") === v}>${this.t(`cardeditor.lamp_style_${v}`)}</option>`)}
          </select>
        </label>
        ${pick(this.t("cardeditor.show_icons"), HIDE_TYPES.map((d) => ({ id: d, name: this.t(`cardeditor.hide_${d}`), on: !this._config.hide?.includes(d) })), (id, on) => this.change({ hide: picked(this._config.hide, id, !on) }))}
        <label class="check"
          ><input type="checkbox" .checked=${this._config.badges !== false} @change=${(e: Event) => this.change({ badges: (e.target as HTMLInputElement).checked ? undefined : false })} />
          ${this.t("cardeditor.badges")}</label
        >
        ${(["todo", "calendar"] as const).map((domain) => {
          const all = Object.keys(this._hass?.states ?? {}).filter((id) => id.startsWith(`${domain}.`)).sort();
          if (!all.length) return nothing;
          return pick(
            this.t(`cardeditor.${domain}`),
            all.map((id) => ({ id, name: entityName(this._hass, this._hass?.states[id]) ?? id, on: !!this._config[domain]?.includes(id) })),
            (id, on) => this.change({ [domain]: picked(this._config[domain], id, on) } as Partial<HomesliceCardConfig>),
          );
        })}
      `)}
      ${this.section("overlays", "mdi:layers-outline", html`
        <label
          >${this.t("cardeditor.heatmap")}
          <select @change=${(e: Event) => {
            const h = (e.target as HTMLSelectElement).value;
            this.change({ heatmap: h ? (h as HomesliceCardConfig["heatmap"]) : undefined });
          }}>
            ${HEATMAPS.map((h) => html`<option value=${h} ?selected=${(this._config.heatmap ?? "") === h}>${this.t(`cardeditor.heatmap_${h || "none"}`)}</option>`)}
          </select>
        </label>
        ${this._config.heatmap === "signal"
          ? html`<label
                >${this.t("card.signal_radio")}
                <select data-signal-radio @change=${(e: Event) => this.change({ signal: ((e.target as HTMLSelectElement).value || undefined) as HomesliceCardConfig["signal"] })}>
                  ${([["", this.t("card.signal_all")], ["wifi", "Wi-Fi"], ["zigbee", "Zigbee"], ["zwave", "Z-Wave"], ["thread", "Thread"]] as const).map(([v, name]) => html`<option value=${v} ?selected=${(this._config.signal ?? "") === v}>${name}</option>`)}
                </select>
              </label>
              <p class="hint">${this.t("cardeditor.signal_hint")}</p>`
          : nothing}
        <label ?hidden=${!this._config.heatmap}
          >${this.t("cardeditor.heatmap_style")}
          <select @change=${(e: Event) => {
            // (the default: rooms, for the signal map smooth)
            const style = (e.target as HTMLSelectElement).value as "rooms" | "smooth";
            this.change({ heatmap_style: style === (this._config.heatmap === "signal" ? "smooth" : "rooms") ? undefined : style });
          }}>
            ${(["rooms", "smooth"] as const).map((v) => html`<option value=${v} ?selected=${(this._config.heatmap_style ?? (this._config.heatmap === "signal" ? "smooth" : "rooms")) === v}>${this.t(`cardeditor.heatmap_style_${v}`)}</option>`)}
          </select>
        </label>
        <label class="check"
          ><input type="checkbox" .checked=${this._config.energy === true} @change=${(e: Event) => this.change({ energy: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.energy")}</label
        >
        <label class="check"
          ><input type="checkbox" .checked=${this._config.heating === true} @change=${(e: Event) => this.change({ heating: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.heating")}</label
        >
        <label class="check"
          ><input type="checkbox" .checked=${this._config.presence !== false} @change=${(e: Event) => this.change({ presence: (e.target as HTMLInputElement).checked ? undefined : false })} />
          ${this.t("cardeditor.presence")}</label
        >
        <label class="check"
          ><input type="checkbox" .checked=${!!this._config.climate_hints} @change=${(e: Event) => this.change({ climate_hints: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.climate_hints")}</label
        >
        <label class="check"
          ><input type="checkbox" .checked=${!!this._config.warnings} @change=${(e: Event) => this.change({ warnings: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.warnings")}</label
        >
        <label
          >${this.t("cardeditor.sensor_timeout")}
          <input
            type="number"
            min="0"
            step="1"
            .value=${String(this._config.sensor_timeout ?? "")}
            @change=${(e: Event) => {
              const n = Number((e.target as HTMLInputElement).value);
              this.change({ sensor_timeout: n > 0 ? n : undefined });
            }}
          />
        </label>
      `)}
      ${this.section("controls", "mdi:gesture-tap-button", html`
        <label class="check"
          ><input type="checkbox" .checked=${this._config.interactive === true} @change=${(e: Event) => this.change({ interactive: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.interactive")}</label
        >
        <label ?hidden=${!this._config.interactive}
          >${this.t("cardeditor.reverse_drag")}
          <select
            data-reverse-drag
            @change=${(e: Event) => {
              const which = (e.target as HTMLSelectElement).value as (typeof REVERSE_DRAG)[number];
              this.change({ reverse_drag: which === "none" ? undefined : which });
            }}
          >
            ${REVERSE_DRAG.map((x) => html`<option value=${x} ?selected=${(this._config.reverse_drag ?? "none") === x}>${this.t(`cardeditor.reverse_drag_${x}`)}</option>`)}
          </select>
        </label>
        ${(["room_tap", "room_hold"] as const).map((kind) => {
          const usual = kind === "room_tap" ? "panel" : "isolate";
          const off = this._config.room_panel === false ? "none" : usual;
          return html`<label
            >${this.t(`cardeditor.${kind}`)}
            <select
              data-room-action=${kind}
              @change=${(e: Event) => {
                const does = (e.target as HTMLSelectElement).value as RoomAction;
                // (the older `room_panel: false` is both of them doing nothing)
                const other = kind === "room_tap" ? "room_hold" : "room_tap";
                const kept = this._config.room_panel === false ? { room_panel: undefined, [other]: this._config[other] ?? "none" } : {};
                this.change({ ...kept, [kind]: does === usual ? undefined : does });
              }}
            >
              ${ROOM_ACTIONS.map((x) => html`<option value=${x} ?selected=${(this._config[kind] ?? off) === x}>${this.t(`cardeditor.room_action_${x}`)}</option>`)}
            </select>
          </label>`;
        })}
        <label class="check"
          ><input type="checkbox" data-search .checked=${this._config.search !== false} @change=${(e: Event) => this.change({ search: (e.target as HTMLInputElement).checked ? undefined : false })} />
          ${this.t("cardeditor.search")}</label
        >
        ${this._config.controls
          ? this.renderControlGroups(this._config.controls)
          : html`<label
          >${this.t("cardeditor.controls_corner")}
          <select data-controls-corner @change=${(e: Event) => this.change({ controls_corner: (e.target as HTMLSelectElement).value === "bottom_left" ? undefined : ((e.target as HTMLSelectElement).value as HomesliceCardConfig["controls_corner"]) })}>
            ${(["bottom_left", "bottom_right", "top_left", "top_right"] as const).map((v) => html`<option value=${v} ?selected=${(this._config.controls_corner ?? "bottom_left") === v}>${this.t(`cardeditor.controls_corner_${v}`)}</option>`)}
          </select>
        </label>
        <label
          >${this.t("cardeditor.controls_direction")}
          <select data-controls-direction @change=${(e: Event) => this.change({ controls_direction: (e.target as HTMLSelectElement).value === "vertical" ? "vertical" : undefined })}>
            ${(["horizontal", "vertical"] as const).map((v) => html`<option value=${v} ?selected=${(this._config.controls_direction ?? "horizontal") === v}>${this.t(`cardeditor.controls_direction_${v}`)}</option>`)}
          </select>
        </label>
        <label class="check"
          ><input type="checkbox" .checked=${this._config.walk === true} @change=${(e: Event) => this.change({ walk: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.walk")}</label
        >
        <label class="check"
          ><input type="checkbox" .checked=${this._config.time_travel === true} @change=${(e: Event) => this.change({ time_travel: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.time_travel")}</label
        >
        <label class="check"
          ><input type="checkbox" .checked=${this._config.all_off === true} @change=${(e: Event) => this.change({ all_off: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.all_off")}</label
        >
        <label class="check"
          ><input type="checkbox" data-menu .checked=${this._config.menu === true} @change=${(e: Event) => this.change({ menu: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.menu")}</label
        >
              <button type="button" class="link" data-arrange @click=${() => this.change(asControls(this._config))}>${this.t("cardeditor.controls_arrange")}</button>`}
        ${pick(
          this.t("cardeditor.layers"),
          LAYERS.map((l) => ({ id: l, name: this.t(`card.layer_${l}`), on: !!this._config.layers?.includes(l) })),
          (id, on) => this.change({ layers: picked(this._config.layers, id as Layer, on) }),
        )}
        <label class="check"
          ><input type="checkbox" .checked=${this._config.feedback !== false} @change=${(e: Event) => this.change({ feedback: (e.target as HTMLInputElement).checked ? undefined : false })} />
          ${this.t("cardeditor.feedback")}</label
        >
        <label class="check"
          ><input type="checkbox" .checked=${this._config.tooltips !== false} @change=${(e: Event) => this.change({ tooltips: (e.target as HTMLInputElement).checked ? undefined : false })} />
          ${this.t("cardeditor.tooltips")}</label
        >
      `)}
      ${this.section("popups", "mdi:card-multiple-outline", this.renderPopups())}
      ${this.section("kiosk", "mdi:tablet", html`
        <label
          >${this.t("cardeditor.idle_return")}
          <input
            type="number"
            min="0"
            step="10"
            .value=${String(this._config.idle_return ?? "")}
            @change=${(e: Event) => {
              const n = Number((e.target as HTMLInputElement).value);
              this.change({ idle_return: n > 0 ? n : undefined });
            }}
          />
        </label>
        <label
          >${this.t("cardeditor.night")}
          <select
            @change=${(e: Event) => {
              const v = (e.target as HTMLSelectElement).value;
              this.change({ night: v === "off" ? undefined : v === "time" ? "22:00-06:00" : v });
            }}
          >
            ${(["off", "sun", "time"] as const).map((v) => {
              const current = !this._config.night ? "off" : this._config.night === "sun" ? "sun" : "time";
              return html`<option value=${v} ?selected=${current === v}>${this.t(`cardeditor.night_${v}`)}</option>`;
            })}
          </select>
        </label>
        ${this._config.night && this._config.night !== "sun"
          ? html`<label
              >${this.t("cardeditor.night_range")}
              <input .value=${this._config.night} placeholder="22:00-06:00" @change=${(e: Event) => this.change({ night: (e.target as HTMLInputElement).value.trim() || undefined })} />
            </label>`
          : nothing}
        <label class="check"
          ><input type="checkbox" .checked=${this._config.idle_orbit === true} @change=${(e: Event) => this.change({ idle_orbit: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.idle_orbit")}</label
        >
        <label class="check"
          ><input type="checkbox" .checked=${this._config.clock === true} @change=${(e: Event) => this.change({ clock: (e.target as HTMLInputElement).checked || undefined })} />
          ${this.t("cardeditor.clock")}</label
        >
        <label
          >${this.t("cardeditor.name")}
          <input data-name .value=${String(this._config.name ?? "")} placeholder="hall_tablet" @change=${(e: Event) => this.change({ name: (e.target as HTMLInputElement).value.trim() || undefined })} />
        </label>
        <p class="hint">${this.t("cardeditor.name_hint")}</p>
      `)}
      <p class="hint">${this.t("cardeditor.more")}</p>
    `;
  }

  static override styles = [css`
    :host {
      display: flex;
      flex-direction: column;
      gap: 12px;
      /* a dragged placeholder is placed against the editor */
      position: relative;
    }
    .on-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    /* placeholders: a summary or card, small, in the style of the badges they stand for */
    .place {
      position: absolute;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 28px;
      padding: 0 10px 0 8px;
      box-sizing: border-box;
      border-radius: 14px;
      background: var(--card-background-color, #1c1c1c);
      border: 1px solid var(--primary-color, #03a9f4);
      color: var(--primary-text-color);
      font-size: 12px;
      white-space: nowrap;
      cursor: grab;
      touch-action: none;
      user-select: none;
      --mdc-icon-size: 16px;
      z-index: 1;
    }
    .place ha-icon {
      display: flex;
      color: var(--primary-color, #03a9f4);
    }
    .place.dragging {
      opacity: 0.3;
    }
    .place.ghost {
      cursor: grabbing;
      pointer-events: none;
      z-index: 10;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
    }
    .tray {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      min-height: 44px;
      padding: 8px;
      box-sizing: border-box;
      border: 1px dashed var(--divider-color, #555);
      border-radius: 12px;
    }
    .tray .place {
      position: static;
    }
    .tray-name {
      font-size: 12px;
      color: var(--secondary-text-color);
      margin-inline-end: 4px;
    }
    .placed {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .placed select {
      flex: 1;
      min-width: 0;
    }
    /* a summary: which rooms on a line of its own, below the rest */
    .placed.summary {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
    }
    .placed.summary > [data-summary-scope] {
      grid-area: 2 / 1 / auto / span 3;
    }
    .placed .card-name {
      flex: 1;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 14px;
      --mdc-icon-size: 18px;
    }
    .add {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .add-card {
      display: flex;
      gap: 8px;
      flex: 1;
      min-width: 220px;
    }
    .add-card input {
      flex: 1;
      min-width: 0;
      font: inherit;
      font-size: 14px;
      padding: 8px;
      border-radius: 8px;
      border: 1px solid var(--divider-color, #444);
      background: var(--card-background-color, transparent);
      color: var(--primary-text-color);
    }
    .add button,
    button.remove {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font: inherit;
      font-size: 14px;
      padding: 6px 10px;
      border-radius: 8px;
      border: 1px solid var(--divider-color, #444);
      background: transparent;
      color: var(--primary-text-color);
      cursor: pointer;
      --mdc-icon-size: 18px;
    }
    .add button[disabled] {
      opacity: 0.5;
      cursor: default;
    }
    button.remove {
      padding: 6px;
    }
    [hidden] {
      display: none !important;
    }
    .section {
      border: 1px solid var(--divider-color, #444);
      border-radius: 12px;
    }
    .section summary {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      --mdc-icon-size: 20px;
    }
    .section summary::after {
      content: "";
      width: 7px;
      height: 7px;
      margin-inline: auto 4px;
      border: solid var(--secondary-text-color, currentColor);
      border-width: 0 2px 2px 0;
      transform: rotate(45deg);
    }
    .section[open] summary::after {
      transform: rotate(-135deg);
    }
    .section .chosen {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      text-align: right;
      font-weight: 400;
      color: var(--secondary-text-color);
    }
    .section .one-room > summary {
      padding: 0;
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 40px;
      cursor: pointer;
      font-size: 14px;
      list-style: none;
    }
    .one-room summary::-webkit-details-marker {
      display: none;
    }
    .section .one-room > summary::after {
      content: "";
      width: 6px;
      height: 6px;
      margin: 0 4px;
      border: solid var(--secondary-text-color, currentColor);
      border-width: 0 2px 2px 0;
      transform: rotate(45deg);
    }
    .section .one-room[open] > summary::after {
      transform: rotate(-135deg);
    }
    .one-room > div {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
      margin: 0 0 8px;
      padding: 0 0 4px 14px;
      border-left: 2px solid var(--divider-color, #444);
    }
    button.link {
      align-self: flex-start;
      padding: 6px 0;
      border: none;
      background: none;
      color: var(--primary-color, #03a9f4);
      font: inherit;
      font-size: 14px;
      cursor: pointer;
    }
    .section .options {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 4px 12px 14px;
    }
    .three-d {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    select,
    input:not([type]),
    input[type="number"] {
      font: inherit;
      font-size: 14px;
      padding: 8px;
      border-radius: 8px;
      border: 1px solid var(--divider-color, #444);
      background: var(--card-background-color, transparent);
      color: var(--primary-text-color);
    }
    .row {
      display: flex;
      gap: 12px;
    }
    .row > label {
      flex: 1;
    }
    .preview {
      position: relative;
      border-radius: 12px;
      overflow: hidden;
      background: var(--secondary-background-color, #1c1c1c);
    }
    canvas {
      display: block;
      width: 100%;
      height: 260px;
      cursor: grab;
      touch-action: none;
    }
    .readout {
      position: absolute;
      left: 8px;
      top: 8px;
      font-size: 12px;
      padding: 2px 8px;
      border-radius: 6px;
      background: rgba(0, 0, 0, 0.45);
      color: #fff;
    }
    .hint {
      margin: 0;
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    .hint a {
      color: var(--primary-color, #03a9f4);
    }
    .error {
      color: var(--error-color, #db4437);
    }
  `, controls];
}
