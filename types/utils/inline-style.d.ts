/** Apply a semicolon-separated CSS declaration list through `CSSStyleDeclaration.setProperty`.
 * Firefox rejects `element.style.cssText = ...` under a strict `style-src` CSP without
 * `'unsafe-inline'`, whereas individual `setProperty` calls are allowed across browsers. */
export declare function applyStyleDeclarations(style: CSSStyleDeclaration, declarations: string): void;
