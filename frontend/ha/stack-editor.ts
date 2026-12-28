// Home Assistant's own editor for a list of cards (that of its vertical stack): pick a card, edit it, move it, delete it.

type Cards = Record<string, unknown>[];
export type CardsEditor = HTMLElement & { hass?: unknown; lovelace?: unknown; setConfig(config: { type: string; cards: Cards }): void };

/** Goes to this card, as a tap on its number does. */
export function editCard(editor: CardsEditor, index: number) {
  const stack = editor as unknown as { _selectedCard: number; _GUImode: boolean; _keys?: Map<string, string> };
  // (cards that changed places: each its own editor again)
  stack._keys?.clear?.();
  stack._GUImode = true;
  stack._selectedCard = index;
}

/** A new one, which tells about each change; null where Home Assistant has none (then the cards are written in YAML). */
export async function cardsEditor(changed: (cards: Cards) => void): Promise<CardsEditor | null> {
  try {
    const tag = "hui-vertical-stack-card";
    // creating a (never attached) stack makes HA load it
    (await window.loadCardHelpers?.())?.createCardElement({ type: "vertical-stack", cards: [] });
    await Promise.race([customElements.whenDefined(tag), new Promise((r) => setTimeout(r, 5000))]);
    const editor = await (customElements.get(tag) as unknown as { getConfigElement?: () => Promise<CardsEditor> } | undefined)?.getConfigElement?.();
    if (!editor) return null;
    // (without the stack's title: a popup has its own)
    (editor as unknown as { _schema: unknown[] })._schema = [];
    editor.addEventListener("config-changed", (e) => {
      // (not the card's config: only the cards in it)
      e.stopPropagation();
      const cards = (e as CustomEvent<{ config?: { cards?: Cards } }>).detail.config?.cards;
      if (cards) changed(cards);
    });
    return editor;
  } catch {
    return null;
  }
}
