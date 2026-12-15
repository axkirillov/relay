---
name: relay
description: Reference for what a Relay markdown document supports — tables, checkboxes, runnable shell fences, editable diffs, images, HTML/SVG, and Mermaid diagrams. Load before drafting rich Relay documents or embedding images; use relay-html for HTML/SVG and relay-mermaid for Mermaid.
---

# Relay documents

Run `relay --help` for full CLI flags, task-list options, runnable shell fences, editable diff fences, and exit codes.

For detailed visual authoring rules, see `relay-html` (HTML, CSS, inline SVG) and `relay-mermaid` (Mermaid diagrams and charts).

## Images

Both markdown (`![alt](/abs/path.png)`) and HTML (`<img src="…">`) syntax render in place. Put markdown images on their own line.

- Local paths resolve relative to the document's directory.
- Every local image file must exist **before** `relay` launches; Relay builds its servable file list once at launch, so images written afterward fail with `image not found`. Write the document beside the image or use an absolute path.
- Remote `https:` URLs and inline `data:` URIs also render (`data:` URIs avoid leaving temporary image files behind).
