/**
 * Makes a held Enter count as one press in everything inside `node`. An
 * attachment: `{@attach ignoreHeldEnter}`.
 *
 * A held key repeats after about half a second, and each repeat clicks the
 * focused button. In a control that moves focus when it opens, such as a menu,
 * the press that opened it would go on to choose its first entry. A held Enter
 * in a text area the app puts there still adds lines.
 */
export declare function ignoreHeldEnter(node: HTMLElement): () => void;
