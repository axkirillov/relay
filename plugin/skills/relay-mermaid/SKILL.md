---
name: relay-mermaid
description: Author Mermaid diagrams and numeric charts in a Relay document (class diagrams, flowcharts, sequence diagrams, bar/line charts, pies, quadrant charts, sankeys). Read before putting a mermaid fence in Relay.
---

# Mermaid diagrams and charts in Relay

Use a `mermaid` fence for node-and-edge diagrams and numeric charts (Relay renders Mermaid natively; custom JavaScript and chart libraries are not allowed).

## Diagram rules

- **Supported types:** all Mermaid diagram types render (class diagrams, flowcharts, and sequence diagrams are tested in Relay).
- **Locked styling:** Relay locks theme, colors, font, layout (`dagre`), and `securityLevel` (`strict`). Do not add `%%{init: …}%%` or `config:` directives — they are ignored. `style` and `classDef` still apply; pick colors from the `relay-html` palette.
- **Verify syntax carefully:** a broken diagram stays as raw code with a red error line shown only to the user, not to the agent.
- **Keep diagrams compact:** split large graphs (an 8-box `flowchart TD` can exceed window height) or use a table instead.
- **Caret behavior:** `j`/`k` step over rendered diagrams; jumping into the fence shows source while the caret is inside, and editing it leaves it as source.
- Classes with fields and no methods render an empty methods compartment (standard UML behavior).

```mermaid
classDiagram
  class Order {
    +id: string
    +status: Status
    +total() Money
  }
  class OrderLine {
    +quantity: int
    +price() Money
  }
  class PaymentMethod {
    <<interface>>
    +pay(amount: Money) Receipt
  }
  Order "1" *-- "1..*" OrderLine : contains
  Order ..> PaymentMethod : paid with
  PaymentMethod <|.. Card
```

## Charts

Prefer Mermaid charts over hand-built HTML bars when contrasting numbers:

| Data shape | Mermaid type |
| --- | --- |
| Comparison across items or time | `xychart-beta` (`bar`, `line`) |
| Shares of a whole | `pie` |
| Two-axis 2×2 placement | `quadrantChart` |
| Quantity splitting into flows | `sankey-beta` |

```mermaid
xychart-beta
  title "Latency before and after the release (ms)"
  x-axis ["Mean", "P50", "P99"]
  y-axis "ms" 0 --> 700
  bar [80, 75, 80]
  line [88, 76, 600]
```

- Series colors follow a fixed order: blue, peach, green, mauve.
- Quote every label containing a space, and state the data source (measured, estimated, or illustrative).
- In `quadrantChart`, `quadrant-1` is top-right, then counter-clockwise (`2` top-left, `3` bottom-left, `4` bottom-right), with coordinates `Name: [x, y]` in `0..1`.
- In `sankey-beta`, write unindented CSV rows: `source,target,value`.

## Pre-launch checklist

- Valid Mermaid syntax with no `%%{init}%%` or `config:` header.
- Compact layout that fits in the window.
- Every chart states where its numbers came from, and any custom `style`/`classDef` uses the `relay-html` palette.
