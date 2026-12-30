/** Show successive versions of trusted HTML in `root`, keeping the leading
 * top-level nodes that did not change. When a document grows at its end, only
 * the end is parsed, styled, and laid out again, and what an app attached to
 * the earlier blocks (diagrams, image buttons, a text selection) stays.
 *
 * Kept nodes may be wrapped by the app, and nodes it adds inside them are
 * left alone. */
export function htmlPatcher(root: HTMLElement): (html: string) => void {
  // The leading nodes of `root` whose own markup is known, in order.
  let shown: { html: string; node: ChildNode }[] = [];

  return (html) => {
    let kept = 0;
    let offset = 0;
    for (const { html: markup, node } of shown) {
      if (!html.startsWith(markup, offset) || !root.contains(node)) break;
      kept += 1;
      offset += markup.length;
    }
    shown.length = kept;

    let last: Node | null = shown[kept - 1]?.node ?? null;
    while (last?.parentNode && last.parentNode !== root) last = last.parentNode;
    const range = document.createRange();
    range.selectNodeContents(root);
    if (last) range.setStartAfter(last);
    range.deleteContents();

    const template = document.createElement("template");
    template.innerHTML = html.slice(offset);
    for (const node of template.content.childNodes) {
      const markup = node instanceof Text ? node.data : (node as Element).outerHTML;
      // The parser changed this node, or its text has escapes, so where it
      // ends in the source is unknown. It and the rest are replaced each time.
      if (!html.startsWith(markup, offset)) break;
      shown.push({ html: markup, node });
      offset += markup.length;
    }
    root.append(template.content);
  };
}
