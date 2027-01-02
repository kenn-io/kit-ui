/** Apply a semicolon-separated CSS declaration list through `CSSStyleDeclaration.setProperty`.
 * Firefox rejects `element.style.cssText = ...` under a strict `style-src` CSP without
 * `'unsafe-inline'`, whereas individual `setProperty` calls are allowed across browsers. */
export function applyStyleDeclarations(style: CSSStyleDeclaration, declarations: string): void {
  for (const declaration of splitCssDeclarations(declarations)) {
    const separator = declaration.indexOf(":");
    if (separator <= 0) continue;
    const property = declaration.slice(0, separator).trim();
    let value = declaration.slice(separator + 1).trim();
    if (!property || !value) continue;
    let priority = "";
    if (/\s*!important$/i.test(value)) {
      value = value.replace(/\s*!important$/i, "").trim();
      priority = "important";
    }
    if (!value) continue;
    style.setProperty(property, value, priority);
  }
}

function splitCssDeclarations(declarations: string): string[] {
  const result: string[] = [];
  let start = 0;
  let quote: '"' | "'" | null = null;
  let parenDepth = 0;

  for (let index = 0; index < declarations.length; index += 1) {
    const char = declarations[index];
    if (quote) {
      if (char === "\\") {
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "(") {
      parenDepth += 1;
    } else if (char === ")" && parenDepth > 0) {
      parenDepth -= 1;
    } else if (char === ";" && parenDepth === 0) {
      const part = declarations.slice(start, index).trim();
      if (part) result.push(part);
      start = index + 1;
    }
  }

  const trailing = declarations.slice(start).trim();
  if (trailing) result.push(trailing);
  return result;
}
