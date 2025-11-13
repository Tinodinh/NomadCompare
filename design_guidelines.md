# Design Guidelines: Quality of Life City Comparison Tool

## Design Approach
**Selected Approach:** Design System - Material Design 3
**Justification:** Information-dense application requiring exceptional data clarity, structured comparison views, and robust data visualization patterns. Material Design provides comprehensive guidelines for dashboards, data tables, and interactive components essential for metric comparison.

**Reference Inspiration:** Linear (clean data presentation), Notion (structured content hierarchy), Carbon Design (data-heavy tables)

## Core Design Elements

### A. Typography
**Font Family:** Inter via Google Fonts CDN
- **Headers (H1):** 2.5rem (40px), font-weight 700, tracking tight
- **Headers (H2):** 2rem (32px), font-weight 600
- **Headers (H3):** 1.5rem (24px), font-weight 600
- **Body Large:** 1.125rem (18px), font-weight 400, line-height 1.6
- **Body Regular:** 1rem (16px), font-weight 400, line-height 1.5
- **Labels/Metrics:** 0.875rem (14px), font-weight 500, uppercase tracking
- **Data Values:** 1.5rem (24px), font-weight 600 (for prominent scores)

### B. Layout System
**Spacing Primitives:** Tailwind units of 2, 4, 6, 8, 12, 16
- **Container Max-Width:** max-w-7xl for main content
- **Section Padding:** py-12 (mobile), py-16 (desktop)
- **Card Padding:** p-6 standard, p-8 for detailed views
- **Grid Gaps:** gap-4 for tight layouts, gap-6 for card grids, gap-8 for major sections
- **Comparison Columns:** Equal-width grid with gap-6 between cities

### C. Component Library

**1. City Selection Cards**
- Compact cards in grid layout (grid-cols-1 md:grid-cols-2 lg:grid-cols-3)
- Card structure: City name + country (top), overall score badge (prominent), mini radar chart preview, "Add to Compare" button
- Hover state: subtle elevation increase, border highlight

**2. Comparison Dashboard Layout**
- Sticky header with selected cities (horizontal scroll if 5 cities)
- Main comparison area: synchronized side-by-side panels
- Each city panel: equal width column with consistent internal structure
- Bottom section: detailed metrics table with sticky category headers

**3. Radar Charts (Primary Visualization)**
- 10-point radar showing all quality categories
- Consistent sizing: 300x300px for comparison view, 400x400px for detail view
- Overlay multiple cities with distinct line styles and opacity for comparison
- Labels positioned outside chart perimeter

**4. Score Display Components**
- **Overall Score:** Large circular gauge (0-100) with gradient fill based on score range
- **Category Scores:** Horizontal bar charts with labeled values at end
- **Score Badge:** Rounded badge with score value, size variants (sm, md, lg)

**5. Weight Adjustment Panel**
- Vertical stack of labeled sliders (one per category)
- Real-time percentage display next to each slider
- Visual indicator showing total = 100% constraint
- "Reset to Default" and "Apply Weights" action buttons

**6. Metrics Data Table**
- Sticky column headers with category grouping
- Alternating row backgrounds for readability
- Compact cell padding (px-4 py-2)
- Sortable columns with directional indicators
- Highlight best/worst values per row with subtle background

**7. City Detail Modal/Page**
- Hero section: City name, country, map thumbnail, overall score
- Tabbed interface: Overview, Economics, Safety, Environment, etc.
- Each tab: category score + detailed metrics list + supporting charts

**8. Navigation**
- Clean top navigation: Logo left, Search center, "Compare" button right
- Breadcrumb navigation for detail views
- Comparison cart indicator (shows number of selected cities)

### D. Data Visualization Principles
- **Chart Library:** Chart.js via CDN
- **Color Coding:** Gradient scale for scores (red 0-40, yellow 40-70, green 70-100)
- **Consistency:** Use same chart types for same data across all cities
- **Accessibility:** Include data tables as alternative to visual charts
- **Icons:** Heroicons for category indicators (dollar sign for economic, shield for safety, etc.)

## Layout Structure

**Search/Home Page:**
- Search bar with autocomplete (max-w-2xl, centered, mb-12)
- "Popular Cities" section: 3-column grid of city cards with scores
- Clear "Select up to 5 cities to compare" instruction

**Comparison View:**
- Split-screen or multi-column layout (responsive: 1 col mobile, 2 col tablet, 3-5 col desktop)
- Synchronized scrolling for detailed metrics
- Fixed comparison controls (weights panel) in sidebar
- Export/Share buttons in top-right corner

**Interaction Patterns:**
- Click city card → Add to comparison (max 5, visual feedback)
- Drag sliders → Immediate score recalculation with smooth transitions
- Click category → Expand detailed breakdown
- Minimize animations: only use for data transitions and score updates

## Images
No hero images required. This is a data-focused utility application. Use:
- Small map thumbnails for city location context (150x100px)
- City skyline icons (optional, decorative only)
- Category icons from Heroicons library throughout