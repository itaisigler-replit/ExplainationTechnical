# Design Guidelines: MolecuLab - IUPAC Molecule Structure Analyzer

## Design Approach

**Selected Approach:** Design System (Material Design) + Scientific Visualization Principles

**Justification:** This is a utility-focused scientific application where clarity, precision, and functionality take precedence. Material Design provides excellent patterns for data-dense applications while maintaining clean hierarchy. We'll adapt it with chemistry software conventions (PubChem, molecular analysis tools) for familiarity.

**Core Principles:**
- Scientific precision over visual flourish
- Information hierarchy that guides workflow
- Spatial organization reflecting mental model (input → process → output → actions)
- Minimal decoration to keep focus on molecular structures

## Typography System

**Font Stack:**
- Primary: Inter or Roboto (via Google Fonts CDN)
- Monospace: JetBrains Mono for SMILES notation and chemical formulas

**Hierarchy:**
- Page Title: 2.5rem (40px), semibold
- Section Headers: 1.25rem (20px), medium
- Input Labels: 0.875rem (14px), medium, uppercase tracking
- Body Text: 1rem (16px), regular
- Data Display (formulas/SMILES): 0.9375rem (15px), monospace
- Button Text: 0.9375rem (15px), medium

## Layout System

**Spacing Primitives:** Use Tailwind units of 2, 4, 6, 8, 12, 16, 20, 24

**Grid Structure:**
```
Header: Full-width, py-6
Input Section: max-w-4xl mx-auto, py-8
Canvas Section: max-w-6xl mx-auto, py-12
Info Display: Sticky below canvas, py-4
Controls: Grouped inline, gap-4
```

**Section Spacing:**
- Between major sections: py-12 to py-16
- Within sections: py-6 to py-8
- Component internal padding: p-4 to p-6

**Responsive Breakpoints:**
- Mobile: Stack all controls vertically, canvas fills width
- Tablet (768px+): Two-column controls layout
- Desktop (1024px+): Horizontal control bars, larger canvas

## Component Library

### Input Controls
**Text Input:**
- Height: h-12
- Padding: px-4
- Border width: border-2
- Focus ring: ring-4 with offset
- Corner radius: rounded-lg
- Placeholder opacity: 50%

**Primary Button (Draw Structure):**
- Height: h-12
- Padding: px-6
- Font: medium weight
- Corner radius: rounded-lg
- Shadow: subtle elevation

**Secondary Buttons (Clear, Reset):**
- Height: h-10
- Padding: px-4
- Border: border-2
- Corner radius: rounded-md

**Dropdown Select:**
- Match text input height: h-12
- Padding: px-4
- Chevron icon positioned right

### Canvas Display Area
**Container:**
- Border: border-2
- Corner radius: rounded-xl
- Shadow: Medium elevation (shadow-md)
- Background: Pure white for scientific accuracy
- Padding: p-8 around canvas element
- Aspect ratio: Maintain 4:3 canvas

**Canvas Element:**
- Width: 800px (scales responsively)
- Height: 600px (scales responsively)
- Centered within container

### Data Display Panel
**Molecular Information Bar:**
- Layout: Horizontal flex with gap-6
- Background: Subtle panel treatment
- Border top: border-t-2
- Padding: py-4 px-6
- Items: Space-between alignment

**Info Items:**
```
Label: Uppercase, 0.75rem, medium, opacity-60
Value: Monospace, 1rem, medium
Icon: 20px × 20px (Heroicons)
```

### Loading & Error States
**Loading Indicator:**
- Centered overlay on canvas area
- Spinner: 48px × 48px animated
- Text below spinner: 0.875rem, opacity-70
- Background: Semi-transparent overlay

**Error Messages:**
- Background: Soft error panel
- Border left: 4px accent
- Padding: p-4
- Icon: 24px warning icon (Heroicons)
- Typography: 0.9375rem, medium

### Control Panels
**Toolbar Layout:**
- Horizontal flex with gap-3
- Align items center
- Responsive: Wrap on mobile

**Icon Buttons (Zoom controls):**
- Size: w-10 h-10
- Icon: 20px × 20px
- Corner radius: rounded-md
- Border: border-2 on secondary

**Toggle Controls (Transparent BG):**
- Checkbox: w-5 h-5
- Label: 0.875rem, gap-2 from checkbox

## Visual Hierarchy

**Z-Index Layers:**
1. Base canvas: z-0
2. Loading overlay: z-10
3. Error messages: z-20
4. Dropdown menus: z-30

**Information Flow (Top to Bottom):**
1. Header with application title (py-6)
2. Input section with prominent text field and examples dropdown (py-8)
3. Primary action button group (gap-4)
4. Canvas section as focal point (py-12, max visual weight)
5. Molecular data display bar (sticky positioning)
6. Secondary controls toolbar (py-6)

**Visual Weight Distribution:**
- Canvas area: 60% visual attention (largest, centered, elevated)
- Input controls: 25% (clear labels, appropriate sizing)
- Data/metadata: 10% (subtle, informative)
- Secondary actions: 5% (de-emphasized but accessible)

## Responsive Behavior

**Mobile (< 768px):**
- Single column layout
- Canvas width: 100vw - 32px
- Canvas height: Auto-scaled maintaining aspect ratio
- Controls stack vertically with gap-4
- Toolbar wraps with gap-2

**Tablet (768px - 1024px):**
- Canvas: 90vw max-width
- Controls: Two-column grid
- Info panel: Horizontal scroll if needed

**Desktop (1024px+):**
- Canvas: Fixed 800×600 or slightly larger
- All controls horizontal
- Generous whitespace: px-8 to px-16 on containers

## Accessibility

- Focus indicators: ring-4 with 2px offset
- Keyboard navigation: Tab order follows visual flow
- ARIA labels on all interactive elements
- Error messages: role="alert"
- Loading states: aria-live="polite"
- Minimum touch target: 44px × 44px for mobile
- Contrast ratios: Follow WCAG AA (text elements)
- Canvas alt text: Describe molecular structure when available

## Images

**No hero images required** - This is a utility application focused on generated molecular structures.

**Icon Library:** Heroicons (outline style)
- Search/magnify for examples
- Download for PNG export
- Zoom in/out icons
- Refresh/reset icons
- Warning/error icons

The molecular structures themselves are dynamically generated on the canvas element and serve as the primary visual content.