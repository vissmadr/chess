# Design

Do not explain the obvious in the UI. Let the board and controls show turns, checks and results without redundant labels or instructions.

Keep panel dimensions and content positions stable when an action fails. Use a control state for field errors and a dismissible overlay for messages. Never insert an error row above results or force a collapsed panel open. Keep recovery actions accessible after dismissal. In wide layouts, check that Stats still aligns with the board and that its last visible row stays in place.

Keep buttons and their neighbors the same size when labels change. Use the shared `.pair` or `.choices` grids for two or three actions and check the longest label at narrow panel widths.
