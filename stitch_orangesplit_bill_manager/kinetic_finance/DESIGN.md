---
name: Kinetic Finance
colors:
  surface: '#fbf9f8'
  surface-dim: '#dbdad9'
  surface-bright: '#fbf9f8'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f5f3f3'
  surface-container: '#efeded'
  surface-container-high: '#e9e8e7'
  surface-container-highest: '#e4e2e2'
  on-surface: '#1b1c1c'
  on-surface-variant: '#5b4137'
  inverse-surface: '#303031'
  inverse-on-surface: '#f2f0f0'
  outline: '#8f7065'
  outline-variant: '#e4bfb1'
  surface-tint: '#a63b00'
  primary: '#a63b00'
  on-primary: '#ffffff'
  primary-container: '#ff5f00'
  on-primary-container: '#531a00'
  inverse-primary: '#ffb599'
  secondary: '#5f5e5f'
  on-secondary: '#ffffff'
  secondary-container: '#e2dfe0'
  on-secondary-container: '#636263'
  tertiary: '#5d5e60'
  on-tertiary: '#ffffff'
  tertiary-container: '#939495'
  on-tertiary-container: '#2b2d2e'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffdbce'
  primary-fixed-dim: '#ffb599'
  on-primary-fixed: '#370e00'
  on-primary-fixed-variant: '#7f2b00'
  secondary-fixed: '#e5e2e3'
  secondary-fixed-dim: '#c8c6c7'
  on-secondary-fixed: '#1b1b1c'
  on-secondary-fixed-variant: '#474647'
  tertiary-fixed: '#e2e2e3'
  tertiary-fixed-dim: '#c6c6c7'
  on-tertiary-fixed: '#1a1c1d'
  on-tertiary-fixed-variant: '#454748'
  background: '#fbf9f8'
  on-background: '#1b1c1c'
  surface-variant: '#e4e2e2'
typography:
  headline-xl:
    fontFamily: Manrope
    fontSize: 40px
    fontWeight: '700'
    lineHeight: 48px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Manrope
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Manrope
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.05em
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 8px
  xs: 4px
  sm: 12px
  md: 24px
  lg: 48px
  xl: 80px
  container-max: 1200px
  gutter: 24px
---

## Brand & Style

The design system is anchored in the concept of "Effortless Equity." It targets young professionals and groups who value transparency and speed in their financial dealings. The brand personality is energetic yet grounded, utilizing a high-energy primary color to drive action while maintaining a professional structure that evokes the reliability of a high-end fintech institution.

The visual style is **Corporate / Modern** with a lean towards **Minimalism**. It prioritizes clarity through generous whitespace, high-contrast typography, and a "function-first" hierarchy. By stripping away decorative distractions, the system ensures that the complex task of splitting bills feels light, manageable, and trustworthy.

## Colors

The palette revolves around a high-visibility **Bright Orange** (#FF5F00), used strategically for primary actions and key data points to maintain momentum. This is balanced by a dominant **White** background to ensure a "clean" feel. 

- **Primary:** Bright Orange is used for the "Hero" actions (Add Bill, Settle Up) and progress indicators.
- **Secondary:** A deep "Off-Black" (#1A1A1B) provides grounding for text and structural icons.
- **Tertiary:** A soft cool grey (#F4F4F5) is used for card backgrounds and table headers to create subtle separation without introducing heavy lines.
- **Success/Error:** Traditional semantic colors (Emerald/Rose) are used with low saturation to keep the focus on the primary brand color.

## Typography

This design system utilizes a dual-sans-serif approach to balance modern character with utility. **Manrope** is used for headlines to provide a refined, geometric feel that looks professional and trustworthy. **Inter** is used for all functional body text, data tables, and forms due to its exceptional legibility and systematic performance in dense UI layouts.

Emphasis is placed on a strict vertical rhythm and clear hierarchy. Numerical data in bill summaries should utilize tabular lining (available in Inter) to ensure decimals align perfectly in vertical lists.

## Layout & Spacing

The design system employs a **Fixed Grid** model for desktop (12 columns, 1200px max-width) and a **Fluid** model for mobile. It uses an 8px base grid to ensure consistent alignment across all components.

- **Margins:** Large outer margins (48px+) on desktop to center the content and reduce cognitive load.
- **Rhythm:** Use "lg" spacing between major sections and "md" spacing between cards or table groups.
- **Density:** Financial tables should maintain a "comfortable" density—never "compact"—to ensure users don't misread line items.

## Elevation & Depth

To maintain a "Modern Professional" aesthetic, this design system avoids heavy shadows. Depth is communicated primarily through **Tonal Layers** and **Low-contrast Outlines**.

- **Level 0 (Base):** The main background color (White).
- **Level 1 (Cards/Surface):** Uses a Tertiary grey (#F4F4F5) background with no shadow, or a White background with a 1px border in #E4E4E7.
- **Level 2 (Active/Floating):** Used for modals or active dropdowns. These employ a very soft, diffused ambient shadow (0px 10px 30px rgba(0,0,0,0.04)) to suggest "lift" without appearing heavy or dated.

## Shapes

The shape language is **Rounded**, reflecting a modern and accessible financial tool. A 0.5rem (8px) corner radius is the standard for primary components like input fields and small cards. 

Large summary containers and "Settle Up" buttons should use **rounded-lg** (16px) or **rounded-xl** (24px) to feel more inviting and distinct from the more utilitarian data tables. Icons should follow a consistent "Soft" stroke style with slightly rounded ends.

## Components

### Buttons
- **Primary:** Solid Bright Orange with White text. Bold weight.
- **Secondary:** White background with a 1px #1A1A1B border. 
- **Ghost:** No background, Secondary text color, used for "Cancel" or "Go Back" actions.

### Cards for Summaries
Summaries should be housed in "Level 1" surfaces. They must include a clear headline, a primary metric (e.g., "You are owed $450.00"), and a secondary action link.

### Clean Data Tables
Tables should eliminate vertical lines. Use subtle horizontal dividers (1px #F4F4F5). The header row should be in #F4F4F5 with `label-md` typography. Rows should have a subtle hover state to assist in tracking line items.

### Intuitive Forms
Input fields use a 1px #E4E4E7 border that turns Bright Orange on focus. Labels sit outside the field in `label-sm` for permanent visibility. Use "Input Groups" for currency symbols (e.g., a fixed "$" prefix) to simplify data entry.

### Chips/Tags
Used for participant names or categories. These should be pill-shaped with a Tertiary background and `body-sm` text to keep them unobtrusive.