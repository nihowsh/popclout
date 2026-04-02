# Design System Specification: Bubblegum Brutalism

## 1. Overview & Creative North Star: "The Neon Rebel"
This design system is a high-octane collision between maximalist energy and premium editorial precision. We call this aesthetic **The Neon Rebel**. It rejects the sterile, "safe" layouts of modern SaaS in favor of intentional asymmetry, liquid textures, and "bubblegum brutalism"—a style that is physically soft (large radii) but visually aggressive (high contrast and oversized type).

To master this system, you must balance chaos with control. While elements may float, overlap, or break the grid, they are anchored by a sophisticated tonal hierarchy and a ruthless commitment to depth over borders.

---

## 2. Colors & Surface Logic
The palette is designed for high-impact resonance. It utilizes a `surface-container` strategy to create a "liquid dark mode" where depth is felt, not seen through lines.

### The Palette
*   **Primary (Hot Pink/Bubblegum):** `primary` (#ff89ad) to `primary_fixed_dim` (#ff5192). Used for high-action triggers and brand moments.
*   **Secondary (Electric Purple):** `secondary` (#9990ff). Acts as the cooling agent to the pink, used for depth and "glossy" gradients.
*   **Tertiary (Neon Lime):** `tertiary_fixed` (#c5fe00). Use sparingly as a "high-voltage" accent for notifications, success states, or critical CTAs.
*   **Neutral (Deep Black/Off White):** `background` (#0e0e0e) and `on_background` (#ffffff).

### The "No-Line" Rule
**Explicit Instruction:** Traditional 1px solid borders are strictly prohibited for sectioning. Separation must be achieved through:
1.  **Tonal Shifts:** Placing a `surface_container_low` card against a `surface` background.
2.  **Shadow Depth:** Using ambient glows to lift a layer.
3.  **Negative Space:** Utilizing the `spacing-10` (3.5rem) or `spacing-16` (5.5rem) tokens to let content breathe.

### Glass & Gradient Signature
To move beyond a "flat" look, use the **Liquid Gloss** technique.
*   **Floating Elements:** Apply `surface_variant` at 60% opacity with a 20px `backdrop-blur`.
*   **Signature Gradient:** Transitions from `primary` to `secondary` to a deep blue should be used for hero backgrounds and primary buttons to simulate a "liquid plastic" texture.

---

## 3. Typography: Editorial Impact
The typography strategy relies on extreme scale contrast. We use **Epilogue** for its brutalist weight and **Inter** for its functional clarity.

*   **Display (Epilogue, 800-900 weight):** `display-lg` (3.5rem) and `display-md` (2.75rem) should use a negative letter-spacing (-0.04em). These are your "vibe" setters—they should often overlap image edges or break container boundaries.
*   **Headline (Epilogue, 700-800 weight):** Used for section titles. Keep line-height tight (1.1) to maintain the "heavy" aesthetic.
*   **Body (Inter, 400 weight):** `body-lg` (1rem) is the workhorse. High legibility is the priority here to balance the "loud" display type. Use `on_surface_variant` (#adaaaa) for secondary body text to create a clear hierarchy.

---

## 4. Elevation & Depth: Tonal Layering
We do not use structural lines to define space. We use physical layering principles.

### The Layering Principle
*   **Level 0 (Base):** `surface` (#0e0e0e).
*   **Level 1 (Sections):** `surface_container_low` (#131313).
*   **Level 2 (Cards/Modules):** `surface_container` (#1a1919).
*   **Level 3 (Pop-overs/Modals):** `surface_bright` (#2c2c2c).

### Ambient Shadows & "Ghost Borders"
*   **Floating State:** Use a shadow with a 40px blur, 0px offset, and 8% opacity. The shadow color should be tinted with `secondary` (Purple) to create a "neon underglow" rather than a grey shadow.
*   **The Ghost Border:** If a container lacks contrast (e.g., an image on a dark background), use `outline_variant` at **15% opacity**. Never 100%.

---

## 5. Components & Interaction

### Buttons
*   **Primary:** A glossy gradient (`primary` to `secondary`) with `rounded-md` (1.5rem). Text is `on_primary_fixed` (Black). On hover, apply a `tertiary` (Neon Lime) outer glow.
*   **Secondary:** `surface_container_high` background with a "Ghost Border."
*   **Tertiary:** Text-only in `primary_dim`, using `label-md` uppercase.

### Cards & Containers
*   **The Rule:** No dividers. Use `spacing-6` (2rem) as internal padding.
*   **Asymmetry:** Occasionally "break" the card by having an icon or an image bleed 20px outside the top or left edge of the container.
*   **Radius:** Always use `rounded-lg` (2rem) for major containers and `rounded-md` (1.5rem) for nested elements.

### Inputs & Forms
*   **Field Style:** `surface_container_highest` background with a subtle 15% `outline` border. On focus, the border disappears and is replaced by a 2px `tertiary` (Neon Lime) bottom "glow" line.
*   **Validation:** Errors use `error` (#ff6e84) but are styled as "pills" floating near the field, not just red text.

### High-Energy Extras
*   **Scribbles & Blobs:** Use `secondary` and `tertiary` vectors as background decorations. They should sit behind text at 10% opacity to break the "grid" feel.
*   **Micro-interactions:** Elements should "squish" slightly (scale 0.98) on click to mimic the "bubblegum" feel.

---

## 6. Do's and Don'ts

### Do:
*   **Do** overlap elements. Let a heading sit slightly over an image.
*   **Do** use extreme contrast. A Neon Lime button on a Deep Black background is encouraged.
*   **Do** use massive border radii. Sharp corners kill the "bubblegum" vibe.
*   **Do** treat white space as a structural element. 

### Don't:
*   **Don't** use 1px solid dividers to separate content.
*   **Don't** use generic grey shadows. Always tint your shadows with the brand purple or pink.
*   **Don't** use "centered" layouts for everything. Lean into left-aligned, heavy typography with asymmetric imagery.
*   **Don't** shrink the display type. If it feels too big, it’s probably just right.