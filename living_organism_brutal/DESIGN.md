```markdown
# Design System Strategy: The Living Organism

## 1. Overview & Creative North Star
The Creative North Star for this design system is **"The Living Organism."** We are moving away from the static, clinical nature of traditional fintech and into a space that feels biological, hyper-reactive, and pulsing with energy. This is "Bubblegum Brutalism"—a high-fidelity clash of raw structural integrity and glossy, liquid aesthetics.

This system rejects the rigid grid in favor of **Controlled Chaos**. By utilizing intentional asymmetry, overlapping "scribble" shapes, and rotated badges, we create a layout that feels like it’s evolving in real-time. The goal is to simulate "Trading Tension"—where every pixel feels fast, reactive, and alive, as if the UI itself is breathing alongside the market.

## 2. Colors & Atmospheric Depth
Our palette is a high-contrast collision of deep obsidian neutrals and neon "organism" highlights.

*   **The "No-Line" Rule:** 1px solid borders are strictly prohibited for sectioning. Structural boundaries must be defined through background color shifts. For example, a `surface-container-low` (#131313) card should sit on a `surface` (#0e0e0e) background to create definition through tonal weight alone.
*   **Bubblegum Brutalism:** Use the `primary` (#ff7cf5) and `secondary` (#c3f400) pairing to create "High-Urgency" moments. These colors should feel "glossy" via the use of micro-gradients (e.g., transitioning from `primary` to `primary-container`).
*   **The Glass & Gradient Rule:** Floating elements must use Glassmorphism. Apply `surface-variant` (#262626) at 60% opacity with a `24px` backdrop-blur. This ensures the "Living Organism" background noise bleeds through, keeping the UI integrated.
*   **Noise & Texture:** All large surfaces must contain a subtle grain overlay (2% opacity) and "Glow Noise"—soft, blurred blobs of `tertiary_container` (#7000ff) positioned deep in the background to provide a sense of atmospheric depth.

## 3. Typography: The Poster Aesthetic
Typography is treated as a structural element rather than just information.
*   **Display & Headlines (Space Grotesk):** Use `display-lg` and `headline-lg` for market-moving data. These should feel like high-end editorial posters. Impact is achieved through tight letter-spacing and massive scale contrasts.
*   **Body (Be Vietnam Pro):** Reserved for legibility. It provides the "Brutal" grounding to the "Bubblegum" display faces.
*   **Labels (Lexend):** Used for technical data and micro-copy. These should often be paired with the **Controlled Chaos** rule—try rotating `label-sm` elements by -2 or +3 degrees to break the digital monotony.

## 4. Elevation & Trading Tension
Depth is achieved through **Tonal Layering** and "Glow Pulses" rather than standard drop shadows.

*   **The Layering Principle:** Stack `surface-container` tiers from Lowest to Highest. An inner dashboard widget should be `surface-container-highest` (#262626) to feel like it is "closer" to the user than the background.
*   **Ambient Shadows:** When an element must float (like a modal), use a shadow tinted with `surface_tint` (#ff7cf5) at 8% opacity. The blur must be expansive (`xl` scale) to mimic a soft, biological glow rather than a hard edge.
*   **The "Ghost Border" Fallback:** If containment is absolutely necessary, use `outline-variant` (#484847) at 15% opacity. Never use 100% opaque lines.
*   **Micro-Movements:** Every card should have a subtle, perpetual "float" animation (translation of 2px on a 4s loop). This reinforces the "Living Organism" aesthetic.

## 5. Components: Reactive & Alive

### Buttons & High-Urgency CTAs
*   **Primary (The Glow Pulse):** Buttons use a `primary` to `primary_container` glossy liquid gradient. On hover, trigger a "hover explosion"—a brief, rapid expansion of the button's outer glow shadow.
*   **Tertiary:** Use `tertiary` (#ac89ff) text with no container. Hover state should trigger a `secondary` (#c3f400) underline "scribble" shape.

### Cards & Modules
*   **The Organic Card:** Cards must never use dividers. Separate content using the `Spacing Scale` (use `spacing-6` for internal padding).
*   **Ticking Data:** Price points must use "Ticking Animations"—when a value changes, the text should pulse in `secondary` (for up) or `error` (for down) before settling.

### Badges & Labels
*   **Rotated Badges:** Status chips (e.g., "MOONING" or "HOT") should be placed at odd angles (e.g., 5° or -8°) overlapping the edge of their parent container to lean into the "Controlled Chaos."

### Input Fields
*   **Liquid States:** On focus, the input background should transition from `surface_container` to a semi-transparent `tertiary_container`. The "Ghost Border" should glow softly in the `primary` color.

## 6. Do’s and Don’ts

### Do:
*   **Overload the Senses (Intentionally):** Use overlapping shapes and "blob" gradients to fill negative space.
*   **Embrace Speed:** Ensure all transitions are fast (150ms - 250ms) with a "snap" or "spring" easing function.
*   **Vary Roundedness:** Mix `rounded-md` (1.5rem) for main containers with `rounded-full` for action-oriented chips.

### Don’t:
*   **Don't use 1px Borders:** This is the quickest way to kill the premium "Living Organism" feel. Use tone, not lines.
*   **Don't use Static Data:** If a number can move, animate it. The system should feel like it's constantly calculating.
*   **Don't Align Everything:** If a layout feels too "safe" or "template-like," intentionally offset an image or a badge to break the symmetry.
*   **Don't use Grey Shadows:** Shadows should always be a tinted version of the background or a brand color to maintain the high-end "Bubblegum" atmosphere.```