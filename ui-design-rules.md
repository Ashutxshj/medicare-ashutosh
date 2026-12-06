# UI Design Rules — MediCare

This guide defines the visual system for MediCare. Apply it across patient, doctor, pharmacist, and admin screens. Keep the product calm, readable, and focused on clinical and operational tasks.

## Visual system

- Use a grayscale foundation with teal as the brand hue. Reserve green, amber, and red for status meanings, and always pair color with text or an icon.
- Suggested tokens: canvas `#F8FAFC`, surface `#FFFFFF`, border `#E2E8F0`, primary text `#0F172A`, secondary text `#475569`, brand `#0F766E`, soft brand `#F0FDFA`, and sidebar `#0F2937`.
- Use Inter with a system sans-serif fallback. Establish hierarchy through size, weight, and spacing; use sentence case for labels and actions.
- Use a 4px spacing scale, 20–24px card padding, and at least 24px between major sections.
- Use restrained top-lit shadows (`0 1px 3px rgba(15,23,42,.06), 0 4px 12px rgba(15,23,42,.04)`) and consistent corner radii.

## Layout and components

- Align page headings, controls, and content to a shared edge. Use responsive grids that collapse from three columns to two and then one as the viewport narrows.
- Keep desktop role navigation persistent; use a keyboard-accessible drawer or compact navigation on mobile.
- Use consistent primary, secondary, quiet, and destructive button styles. Keep one visually dominant action for the current screen state.
- Use tables for dense comparisons and cards or lists for smaller collections. On small screens, tables should scroll or change to a labeled card layout.
- Give charts titles and readable labels. Give status badges text as well as color.

## Interaction and accessibility

- Provide visible focus, hover, selected, and disabled states. Hover/selection may change color, background, border, or shadow, but not text size, weight, or casing.
- Aim for touch targets of at least 44×44 CSS pixels. Ensure keyboard operation and a visible focus indicator for every control.
- Use semantic headings, buttons, links, and form controls. Every input needs a visible associated label; placeholders are not labels.
- Maintain readable contrast; never communicate status through color alone. Give icon-only controls accessible names.
- Keep primary actions near the task they complete. Sticky controls must not cover content.

## Required screen states

Every API-backed screen must account for loading, empty, error, and success states. Forms need inline validation and understandable recovery guidance. Do not show placeholder data as live data.

## Screen review checklist

1. The title and primary action are clear.
2. Spacing, colors, type, and surfaces follow this guide.
3. Loading, empty, error, and success states are designed.
4. Focus, hover, selected, and disabled states are visible and stable.
5. The layout works at desktop, tablet, and mobile widths.
6. Forms have labels, validation, and understandable errors.
7. Status uses text and visual treatment.
8. Tables and charts work with realistic data.
9. Keyboard users can reach and operate every control.
10. No sample content is presented as live application data.
