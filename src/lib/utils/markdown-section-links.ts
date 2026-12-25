import GithubSlugger from "github-slugger";
import type { Attachment } from "svelte/attachments";

/** One rendered document, which may span several elements. */
export interface SectionDocument {
  /** In reading order. */
  parts: Iterable<Element>;
  /** A diff's tag for the version this document isn't. */
  omit?: "del" | "ins";
}

/** The `id` or `name` written in the document, else the heading GitHub would
 * give that anchor. Matching at click time adds no IDs to the page, so
 * documents sharing a page can't collide. */
function findSection(anchor: string, { parts, omit }: SectionDocument): Element | undefined {
  const all = (selector: string) =>
    Array.from(parts)
      .flatMap((part) => Array.from(part.querySelectorAll(selector)))
      .filter(
        (element) =>
          !element.closest(".kit-markdown-diff__placeholder") && !(omit && element.closest(omit)),
      );
  const escaped = CSS.escape(anchor);
  const written = all(`[id="${escaped}"], a[name="${escaped}"]`)[0];
  if (written) return written;
  const slugger = new GithubSlugger();
  return all("h1, h2, h3, h4, h5, h6").find((heading) => {
    let text = heading;
    // Only changed blocks hold the other version's words; elsewhere `<del>`
    // is the author's own strikethrough.
    if (omit && heading.closest("[data-kit-diff-changed]")) {
      text = heading.cloneNode(true) as Element;
      for (const other of text.querySelectorAll(omit)) other.remove();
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
      // A modified click asks the browser for a new tab or window.
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = event.target instanceof Element && event.target.closest('a[href^="#"]');
      if (!link) return;
      const anchor = decodeAnchor(link.getAttribute("href")!.slice(1));
      const scope = anchor && documentOf(link, root);
      const section = scope && findSection(anchor, scope);
      if (!section) return;
      event.preventDefault();
      for (let el = section.closest("details"); el; el = el.parentElement!.closest("details")) {
        el.open = true;
      }
      section.scrollIntoView({ block: "start" });
    };
    root.addEventListener("click", follow);
    return () => root.removeEventListener("click", follow);
  };
}

function decodeAnchor(anchor: string): string {
  try {
    return decodeURIComponent(anchor);
  } catch {
    return anchor;
  }
}
