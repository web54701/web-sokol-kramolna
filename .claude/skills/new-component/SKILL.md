---
name: new-component
description: Scaffold a new React component following project conventions
---

Create a new React functional component at `src/components/<ComponentName>.tsx`.
Put its styles in the existing stylesheets in `src/styles/`. Follow these conventions:
- Use the `--sk-*` CSS custom properties from `src/styles/tokens.css` for colors (--sk-ink, --sk-cream-100, --sk-rust, --sk-line, etc.)
- The site has no dark mode — don't add dark styles
- Use a named export (`export function <ComponentName>`)
- Type the props; TypeScript strict mode rejects untyped ones

Component name: $ARGUMENTS
