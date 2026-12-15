---
name: relay-html
description: Draw visual blocks with HTML, CSS, and inline SVG inside a Relay document, including sanitization limits, theme CSS variables, layout rules, and reusable recipes. Read before placing an HTML block or inline SVG in Relay.
---

# HTML and SVG in Relay

Use `relay-mermaid` for node-and-edge diagrams or numeric charts, HTML/CSS for reflowing boxes and labels, and inline SVG for geometry (arrows, proportions, coordinates). Prefer markdown tables over HTML tables so the user can edit them in place. Draw a visual only when it communicates structure or proportion better than prose.

Keep visual content under ~700px wide (the Relay window is ~60% of display width).

## Sanitization and markup rules

- **Stripped tags and attributes:** `script`, `iframe`, `object`, `embed`, `base`, `link`, `meta`, `form`, `input`, `button`, `textarea`, `select`, `audio`, `video`, all `on*` attributes, `srcdoc`, and `javascript:` / `data:text/html` URLs. No external stylesheets, webfonts, or network requests (except images).
- **No markdown inside HTML:** write `<strong>`/`<em>`, not `**bold**`.
- **Balanced outer element:** wrap the whole visual in one balanced outer tag. Unbalanced tags stay unrendered as raw source. Blank lines inside a balanced outer block are welded back together automatically.
- **Inline `style=` only:** avoid `<style>` blocks (they affect the whole window and detach whenever the user's caret enters the block).
- **Never wrap a shell fence in HTML:** it stops being runnable.
- **Whitespace collapses in HTML:** never indent trees or columns with spaces inside `<div>`s; use `<pre>` or CSS `padding-left`.
- **Sizing and leading:** use `em` (scales with the block's font size, unlike `rem`) and line-height near `1.7` (matching Relay's `15px/1.7` prose).

## Theme palette

Use CSS variables (`var(--blue)`, `fill="var(--blue)"`) so diagrams follow the user's active theme. Fallback hex values are Catppuccin Macchiato:

| Role | CSS variable | Macchiato hex |
| --- | --- | --- |
| Box background | `--base` | `#24273a` |
| Text | `--text` | `#cad3f5` |
| Borders | `--surface0` | `#363a4f` |
| Dim (arrows, labels) | `--overlay1` | `#8087a2` |
| Blue / Sky | `--blue` / `--sky` | `#8aadf4` / `#91d7e3` |
| Green (good) | `--green` | `#a6da95` |
| Peach (warn) | `--peach` | `#f5a97f` |
| Red (bad) | `--red` | `#ed8796` |
| Mauve | `--mauve` | `#c6a0f6` |
| Emphasis | `--white` | `#ffffff` |

## Visual verification

Render complex HTML/SVG in headless Chrome and inspect the PNG before launching Relay:

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
  --window-size=900,400 --screenshot=out.png "file://$PWD/harness.html"
```

## Recipes

### Flow (HTML)

```html
<div style="display:flex;align-items:center;gap:.5em;flex-wrap:wrap;font-size:13px;line-height:1.7">
  <div style="padding:.35em .7em;border:1px solid var(--blue);border-radius:4px">scraper</div>
  <span style="color:var(--overlay1)">→</span>
  <div style="padding:.35em .7em;border:1px solid var(--blue);border-radius:4px">BFF</div>
  <span style="color:var(--red)">→ 20.6s</span>
  <div style="padding:.35em .7em;border:1px solid var(--red);border-radius:4px">creator-admin</div>
</div>
```

### Proportion bar (HTML)

```html
<div style="font-size:13px;line-height:1.7">
  <div style="display:flex;align-items:center;gap:.6em;margin-bottom:.3em">
    <span style="width:9em">unlabelled</span>
    <span style="flex:1;background:var(--surface0);height:14px;border-radius:2px">
      <span style="display:block;width:70.1%;height:100%;background:var(--peach);border-radius:2px"></span>
    </span>
    <span style="color:var(--peach)">70.1%</span>
  </div>
</div>
```

### Geometry (SVG)

```html
<svg viewBox="0 0 320 60" width="320" style="max-width:100%">
  <defs>
    <marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,0 L10,5 L0,10 z" fill="var(--overlay1)"/>
    </marker>
  </defs>
  <rect x="1" y="18" width="90" height="26" rx="4" fill="none" stroke="var(--blue)"/>
  <text x="46" y="35" fill="var(--text)" font-size="12" text-anchor="middle">queue</text>
  <line x1="95" y1="31" x2="135" y2="31" stroke="var(--overlay1)" marker-end="url(#a)"/>
  <rect x="139" y="18" width="90" height="26" rx="4" fill="none" stroke="var(--red)"/>
  <text x="184" y="35" fill="var(--text)" font-size="12" text-anchor="middle">worker</text>
</svg>
```

## Pre-launch checklist

- Single balanced outer element; no stripped tags or interactive controls.
- Inline `style=` only (no `<style>` blocks).
- `em` sizing, ~`1.7` line-height, theme CSS variables (never assume a light background).
- No space-based indentation in `<div>`s (`<pre>` or `padding-left` instead).
- Shell fences kept outside HTML blocks.
