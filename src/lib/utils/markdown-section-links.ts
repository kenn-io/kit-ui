import GithubSlugger from "github-slugger";
import type { Attachment } from "svelte/attachments";

/** One rendered document, which may span several elements. */
export interface SectionDocument {
  /** In reading order. */
  parts: Iterable<Element>;
  /** A diff's tag for the version this document isn't. */
  omit?: "del" | "ins";
}

// A link with a target or a download is the browser's to follow.
const SECTION_LINK = 'a[href^="#"]:not([target], [download])';

/** The `id` or `name` written in the document, else the heading GitHub would
 * give that anchor. Matching at click time adds no IDs to the page, so
 * documents sharing a page can't collide. */
function findSection(anchor: string, { parts, omit }: SectionDocument): Element | undefined {
  // The diff's marks only: the author's own `<del>` is part of the text. A list
  // item, row or cell holds its mark, so match its own tag too.
  const kind = omit === "del" ? "delete" : "insert";
  const other =
    omit &&
    `${omit}.kit-markdown-diff__mark, .kit-markdown-diff__structural[data-diff-kind="${kind}"]`;
  const all = (selector: string) =>
    Array.from(parts)
      .flatMap((part) => Array.from(part.querySelectorAll(selector)))
      .filter(
        (element) =>
          !element.closest(".kit-markdown-diff__placeholder") && !(other && element.closest(other)),
      );
  const escaped = CSS.escape(anchor);
  const written = all(`[id="${escaped}"], a[name="${escaped}"]`)[0];
  if (written) return written;
  const slugger = new GithubSlugger();
  return all("h1, h2, h3, h4, h5, h6").find((heading) => {
    let text = heading;
    if (other) {
      text = heading.cloneNode(true) as Element;
      for (const mark of text.querySelectorAll(other)) mark.remove();
    }
    return slugger.slug(text.textContent ?? "") === anchor;
  });
}

/** Scroll to a `#section` link's target instead of changing the page address,
 * which a hash router would take for a route. A link with no target in its
 * document is left to the browser and the app. */
export function sectionLinks(
  documentOf: (link: Element, root: HTMLElement) => SectionDocument | null,
): Attachment<HTMLElement> {
  return (root) => {
    const follow = (event: MouseEvent) => {
      // A modified or non-primary click asks for the browser's own action, such as a new tab.
      const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
      if (event.defaultPrevented || event.button || modified) return;
      const link = event.target instanceof Element && event.target.closest(SECTION_LINK);
      if (!link) return;
      const anchor = decodeAnchor(link.getAttribute("href")!.slice(1));
      const scope = anchor && documentOf(link, root);
      const section = scope && findSection(anchor, scope);
      if (!section) return;
      event.preventDefault();
      for (let d = section.closest("details"); d; d = d.parentElement?.closest("details") ?? null) {
        d.open = true;
      }
      section.scrollIntoView({ block: "start" });
      focusSection(section as HTMLElement);
    };
    root.addEventListener("click", follow);
    return () => root.removeEventListener("click", follow);
  };
}

/** As a native anchor does, so the next Tab continues from the section. */
function focusSection(section: HTMLElement): void {
  if (!section.hasAttribute("tabindex")) {
    section.setAttribute("tabindex", "-1");
    section.addEventListener("blur", () => section.removeAttribute("tabindex"), { once: true });
  }
  section.focus({ preventScroll: true });
}

function decodeAnchor(anchor: string): string {
  try {
    return decodeURIComponent(anchor);
  } catch {
    return anchor;
  }
}
