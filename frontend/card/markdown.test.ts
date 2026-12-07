import { describe, expect, it } from "vitest";
import { imageUrl, localImage, parseInline, parseMarkdown, plainText } from "./markdown";

describe("Markdown in the house book", () => {
  it("reads bold, italic, code and links; bare web addresses become links", () => {
    expect(parseInline("Turn the **yellow** handle *across* the `pipe`")).toEqual([
      { t: "text", v: "Turn the " },
      { t: "b", c: [{ t: "text", v: "yellow" }] },
      { t: "text", v: " handle " },
      { t: "i", c: [{ t: "text", v: "across" }] },
      { t: "text", v: " the " },
      { t: "code", v: "pipe" },
    ]);
    expect(parseInline("See [the manual](https://example.com/m.pdf).")).toEqual([
      { t: "text", v: "See " },
      { t: "a", href: "https://example.com/m.pdf", c: [{ t: "text", v: "the manual" }] },
      { t: "text", v: "." },
    ]);
    expect(parseInline("Call [the plumber](tel:+491234) or https://example.com.")[3]).toEqual({ t: "a", href: "https://example.com", c: [{ t: "text", v: "https://example.com" }] });
  });

  it("keeps links that go nowhere safe as text, and underscores inside words as they are", () => {
    for (const md of ["[click](javascript:alert)", "[click](javascript:alert(1))", "[file](file:///etc/passwd)"]) expect(parseInline(md).some((n) => n.t === "a"), md).toBe(false);
    expect(parseInline("light_kitchen_2")).toEqual([{ t: "text", v: "light_kitchen_2" }]);
  });

  it("makes paragraphs with their line breaks, headings, lists and pictures on their own line", () => {
    const blocks = parseMarkdown("# Shutoff\nBehind the boiler.\nLeft of the pipe.\n\n- Close it\n- Drain\n\n1. One\n2. Two\n\n![The valve](/local/valve.jpg)");
    expect(blocks.map((b) => b.t)).toEqual(["h", "p", "ul", "ol", "img"]);
    expect(blocks[1]).toEqual({ t: "p", c: [{ t: "text", v: "Behind the boiler." }, { t: "br" }, { t: "text", v: "Left of the pipe." }] });
    expect(blocks[2]).toMatchObject({ t: "ul", items: [[{ t: "text", v: "Close it" }], [{ t: "text", v: "Drain" }]] });
    expect(blocks[4]).toEqual({ t: "img", src: "/local/valve.jpg", alt: "The valve" });
  });

  it("shows pictures only from Home Assistant itself", () => {
    expect(localImage("/local/house/valve.jpg")).toBe(true);
    expect(localImage("/local/valve.PNG")).toBe(true);
    expect(localImage("/local/../secrets.yaml")).toBe(false);
    expect(localImage("/local/valve.jpg?track=1")).toBe(false);
    expect(localImage("https://example.com/valve.jpg")).toBe(false);
    expect(localImage("/api/states")).toBe(false);
    // an uploaded photo by its file name, at Home Assistant's photo address
    expect(imageUrl("main-water-shutoff-3f9a0c1d2e3b4a5c.jpg")).toBe("/homeslice_assets/photos/main-water-shutoff-3f9a0c1d2e3b4a5c.jpg");
    expect(imageUrl("/local/valve.jpg")).toBe("/local/valve.jpg");
    expect(imageUrl("../secrets.jpg")).toBeNull();
    expect(imageUrl("https://example.com/valve.jpg")).toBeNull();
  });

  it("gives a note without its marks for a tooltip", () => {
    expect(plainText("**Main** valve, see [manual](https://x.example)")).toBe("Main valve, see manual");
    expect(plainText("# Shutoff\n- Close\n- Drain")).toBe("Shutoff Close, Drain");
  });
});
