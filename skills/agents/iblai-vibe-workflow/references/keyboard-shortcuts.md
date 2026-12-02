# Workflow editor keyboard shortcuts

The keys `WorkflowEditor` handles. The canvas toolbar's tooltips name each
one (Undo ⌘Z), and the **Save** button's tooltip reads "Save (⌘S)" ("Save
(Ctrl+S)" off a Mac).

| Mac | Windows / Linux | Does |
|---|---|---|
| ⌘S | Ctrl+S | Save (instead of the browser's Save Page) |
| ⌘Z | Ctrl+Z | Undo |
| ⇧⌘Z | Ctrl+Shift+Z, Ctrl+Y | Redo |
| ⌘C, ⌘V | Ctrl+C, Ctrl+V | Copy the selected steps and the connections between them; each paste lands 40 px further down and right, with new step ids and a free name for any Output Variable |
| Delete, Backspace | Delete, Backspace | Delete the selected steps or connection (pointer over the canvas) |
| H / V | H / V | Pan / Select tool |
| ⌘+ ⌘− ⌘0 | Ctrl++ Ctrl+− Ctrl+0 | Zoom in / out / reset, while the canvas has focus |

The canvas keys stay out of the way while you type in a field, inside the
step panel (its text fields keep their own undo), and while a dialog or menu
is open; ⌘C with text selected copies the text. ⌘S works anywhere in the
editor outside Preview, except over a dialog. On a keyboard without Latin
letters the physical key counts.
