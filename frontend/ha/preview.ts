// The card that shows beside its editor, in Home Assistant's dialog.

import type { Placing } from "../card/placing";

export type PreviewCard = HTMLElement & { previewPopup?: (id: string | null, placing?: Placing, picked?: number) => void };

/** The Homeslice card nearest to its editor: up from it, in everything around it, never as far as the dashboard behind the dialog. */
export function previewCard(editor: HTMLElement): PreviewCard | null {
  const find = (root: ParentNode): PreviewCard | null => {
    for (const el of root.querySelectorAll<HTMLElement>("*")) {
      // (the card picker in the editor has pictures of cards, too)
      if (el === editor) continue;
      if (el.localName === "homeslice-card") return el;
      const inside = el.shadowRoot && find(el.shadowRoot);
      if (inside) return inside;
    }
    return null;
  };
  for (let node: Node | null = editor.parentNode; node; node = node.parentNode ?? (node as Partial<ShadowRoot>).host ?? null) {
    if ((node as Partial<ShadowRoot>).host?.localName === "home-assistant") return null;
    const found = find(node as unknown as ParentNode);
    if (found) return found;
  }
  return null;
}
