# Design System Document: The Living Organism

## 1. Overview & Creative North Star

### The Creative North Star: "Reactive Neon Brutalism"
This design system rejects the sterile, static nature of modern SaaS. It is an exploration of **The Living Organism**—a digital environment that is fast, noisy, and unashamedly aggressive. We are moving beyond the "template" look by embracing **Controlled Chaos**. 

The system breaks the rigid grid through intentional asymmetry, overlapping containers, and poster-like typography. It is designed to feel as though it is breathing; elements pulse, numbers tick in real-time, and surfaces react to user proximity with liquid glows. We are not just building an interface; we are building a high-octane, premium experience that demands attention through high-contrast vibrance and tactile noise.

---

## 2. Colors & Surface Philosophy

The palette is a high-tension collision of Hot Pinks and Electric Purples against a deep, textured abyss. 

### The "No-Line" Rule
**Explicit Instruction:** 1px solid borders for sectioning are strictly prohibited. In this system, boundaries are defined exclusively through background color shifts or tonal transitions. To separate content, place a `surface-container-low` (#131313) element directly onto the `background` (#0e0e0e).

### Surface Hierarchy & Nesting
Treat the UI as a series of physical layers stacked in a dark room. 
- **Base:** `surface` (#0e0e0e) with a mandatory 3% grain/noise overlay.
- **Mid-Tier:** `surface-container` (#1a1919) for primary content areas.
- **Top-Tier:** `surface-container-highest` (#262626) for floating modals or active states.
Instead of lines, use the **Spacing Scale** (e.g., `12` or `16`) to create breathing room between these shifting tectonic plates.

### The "Glass & Gradient" Rule
To achieve "The Living Organism" feel, use **Liquid Gradients**. A signature move is transitioning from `primary` (#ff89ad) to `secondary` (#9990ff) with a 20px backdrop-blur. This "frosted glass" effect should be applied to floating navigation bars and overlapping cards to soften the brutalist edges.

---

## 3. Typography

The typography is the "poster" element of the brand. It must feel loud, heavy, and intentional.

*   **Display & Headline (Epilogue):** Use the 900 weight exclusively. Tracking must be set to `-0.05em` to create a dense, architectural block of text. 
    *   *Role:* Brand moments, hero statements, and aggressive CTAs.
*   **Title & Body (Space Grotesk):** A monospaced-adjacent feel that provides a "terminal" or "pro" aesthetic.
    *   *Role:* Data visualization, labels, and secondary information.

**Hierarchy as Identity:** 
We use massive scale shifts. A `display-lg` (3.5rem) headline should sit immediately adjacent to a `label-sm` (0.6875rem) data point. This extreme contrast reinforces the brutalist hierarchy.

---

## 4. Elevation & Depth

We eschew traditional drop shadows for **Tonal Layering** and **Ambient Glows**.

*   **The Layering Principle:** Depth is achieved by stacking. A `surface-container-lowest` (#000000) card on a `surface-container-low` (#131313) section creates a "sunken" effect. Conversely, `surface-bright` (#2c2c2c) creates a "raised" effect.
*   **Ambient Glows:** For floating elements, use a shadow with a 40px–60px blur, but instead of black, use a 10% opacity version of `primary` (#ff89ad). This makes the element appear as if it is emitting neon light onto the textured surface below.
*   **The Ghost Border:** If accessibility requires a stroke, use `outline-variant` (#494847) at **15% opacity**. It should be felt, not seen.
*   **Glassmorphism:** Use `surface-variant` at 40% opacity with a `blur(12px)` for any element that overlaps a gradient or another card.

---

## 5. Components

### Buttons (Aggressive CTAs)
*   **Primary:** A liquid gradient (`primary` to `secondary`). On hover, the button must "vibrate" (a micro-jitter animation) and increase its outer glow.
*   **Secondary:** `tertiary_container` (#c5fe00) with black text (`on_tertiary_fixed`). This is the "Neon Lime" disruptor.
*   **Shape:** Use `roundedness-full` for a pill shape or `roundedness-none` for a sharp, brutalist look. Never use the middle-ground `sm` or `md` for buttons.

### Cards & Lists
*   **Layout:** Forbid divider lines. Use `surface-container-high` as a background for list items to separate them from the `surface`.
*   **Chaos Rule:** Cards should occasionally be rotated by 1–2 degrees or overlap the container edge by `spacing-4`.

### Micro-Interactions
*   **Live Ticking:** Any numerical data (prices, counts) should use a "slot machine" rolling animation when values change.
*   **Glowing Pulses:** Notification dots should have a radial pulse using `primary_dim` (#ff6a9d) that expands and fades.

### Input Fields
*   **State:** Default inputs are `surface-container-highest` with no border. On focus, the bottom edge gains a 2px `primary` glow. Error states use `error` (#ff6e84) with a subtle grain texture inside the field.

---

## 6. Do's and Don'ts

### Do
*   **DO** use the spacing scale to create massive, intentional gaps between sections.
*   **DO** overlay a grain texture on all dark surfaces to kill the "flat digital" look.
*   **DO** use `tertiary` (Neon Lime) for "Success" or "Live" states to break the pink/purple dominance.
*   **DO** tilt images or cards slightly to break the "grid" feel.

### Don't
*   **DON'T** use 1px solid borders. Ever.
*   **DON'T** use standard grey shadows. Shadows must be tinted or omitted in favor of tonal shifts.
*   **DON'T** use soft, rounded corners for everything. Mix sharp `none` corners with `full` pills for a high-end editorial feel.
*   **DON'T** let the noise exceed 3-5% opacity; it should be a subconscious texture, not a distraction.