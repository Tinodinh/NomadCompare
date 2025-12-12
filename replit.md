# Quality of Life City Comparison Tool

## Overview

A web application for comparing quality of life metrics across different cities worldwide. Users can search cities, view detailed quality scores across 10 categories (economic, housing, health, safety, education, transportation, environment, culture, governance, infrastructure), customize category weights, and compare multiple cities side-by-side with visualizations including radar charts, cost of living breakdowns, and migration statistics.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript, bundled with Vite
- **Routing**: Wouter (lightweight React router)
- **State Management**: 
  - TanStack React Query for server state
  - SelectedCitiesContext for cross-page city selection (max 5 cities, persists to localStorage)
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with custom design tokens following Material Design 3 principles
- **Typography**: Inter font via Google Fonts

### Backend Architecture
- **Runtime**: Node.js with Express
- **Language**: TypeScript with ESM modules
- **Build**: esbuild for production bundling
- **API Pattern**: RESTful endpoints under `/api/*` prefix

### Data Storage
- **Database**: PostgreSQL via Neon serverless
- **ORM**: Drizzle ORM with Zod schema validation
- **Schema Tables**: cities, quality_metrics, detailed_metrics, exchange_rates_cache, cost_of_living_cache, api_usage_tracking
- **Caching Strategy**: Database-level caching for external API responses (24-48 hour TTL)

### Key Design Decisions

**Monorepo Structure**
- `client/` - React frontend application
- `server/` - Express backend with API routes
- `shared/` - Shared TypeScript types and Drizzle schemas
- Path aliases: `@/` for client src, `@shared/` for shared code

**External API Integration**
- Frankfurter API for real-time currency exchange rates
- Cost of living data with caching to manage API budget
- Fallback mock data when live APIs unavailable

**Scoring System**
- 10 quality categories scored 0-100
- Customizable user weights that normalize to 1.0 total
- Weighted overall score calculation

**Data Source Metadata**
- PopulationTier: mega (10M+), large (1M-10M), medium (500K-1M), small (100K-500K), town (<100K)
- populationGrowthPct: Annual growth rate percentage (negative for declining cities)
- DataSourceInfo: { source, reliability ('real'|'modeled'), lastUpdated, notes }
- "Modeled Scores" badge displayed on ComparisonCard when metrics are modeled estimates

**Globe Visual Encodings**
- 3D Interactive Globe: Uses react-globe.gl with dynamic ESM import (fallback to city grid if WebGL unavailable)
- Country Borders: Semi-transparent polygon borders with country name labels on hover
- Color: Growth rate diverging palette (red=declining <-0.1%, yellow=flat, green=growing >0.5%)
- Blue = Selected cities, Amber = Search matches
- Bubble Size: Population tier (mega=largest, town=smallest)
- Tooltip: Shows city name, country, population, tier, and growth rate
- Auto-rotation with pause on user interaction
- Search: Filters cities, highlights matches in amber, zooms to first match

**City Database Coverage**
- China: 18 cities including all tier-1 and major tier-2 cities (Shanghai, Beijing, Chongqing, Tianjin, Wuhan, Chengdu, Xi'an, Hangzhou, Nanjing, etc.)
- Middle East: 13 cities (Dubai, Riyadh, Tehran, Baghdad, Kuwait City, Doha, Abu Dhabi, Amman, Ankara, etc.)
- Africa: 21 cities (Cairo, Lagos, Kinshasa, Johannesburg, Nairobi, Addis Ababa, Casablanca, Algiers, Accra, etc.)
- Americas: 50+ cities including major US, Canada, Mexico, Brazil cities
- Europe: 30+ cities covering major capitals and tourism destinations
- Asia-Pacific: 25+ cities including Japan, South Korea, Southeast Asia, India, Australia

**Lifestyle Mode & Cost Visualization**
- Budget/Value/Luxury tiers showing lower third, middle, and upper third of cost ranges
- Horizontal whisker charts (CostWhiskerChart) visualizing cost tiers with gradient coloring
- Interactive selection markers showing current lifestyle choice

**Convenience of Entry (Visa/Immigration)**
- Welcome scores (0-100) calculated from: tourist access, digital nomad options, skilled worker, investor, retiree pathways
- Static research-based visa data for 7 countries (Thailand, UAE, Portugal, Japan, USA, Singapore, Germany)
- Expandable accordion sections for each visa type with requirements, costs, and processing times

## API Endpoints

### City Search & Data
- `GET /api/cities/search?q=query&limit=30` - Search cities with accent-folding normalization
- `GET /api/cities/featured` - Get featured cities for homepage display
- `GET /api/cities/:id` - Get city by ID (e.g., "jp-tok" for Tokyo)
- `GET /api/cities/by-country/:country` - Get all cities in a country

### Currency & Cost of Living
- `GET /api/currencies` - List of supported currencies with symbols
- `GET /api/exchange-rates?base=USD` - Live exchange rates from Frankfurter API (cached 24hr)
- `GET /api/currency-strength?home=USD&destination=EUR` - Compare purchasing power between currencies
- `GET /api/cost-of-living/:cityName?country=X&currency=Y` - Cost breakdown with currency conversion
- `GET /api/api-usage` - Monthly API usage stats and budget tracking

### Visa & Immigration
- `GET /api/visa/:countryOrCity` - Visa requirements with welcome score, visa types, and entry details

### Cost Control Features
- 24-hour PostgreSQL cache for exchange rates
- 48-hour cache for cost of living data
- $10/month API budget cap with automatic fallback to static data
- Usage tracking in api_usage_tracking table

## External Dependencies

### Database
- **Neon PostgreSQL**: Serverless Postgres with WebSocket connections
- Connection via `DATABASE_URL` environment variable

### External APIs
- **Frankfurter API** (`api.frankfurter.dev`): Free currency exchange rates, cached 24 hours
- **RapidAPI Cost of Living** (optional): Set RAPIDAPI_KEY to enable live cost data; falls back to static estimates
- **Cost of Living APIs**: Cached 48 hours with monthly budget tracking

### Comparison Tables
- **CostComparisonTable**: Fetches cost data via useQueries for stable hook count, displays rent/food/transport/utilities
- **MigrationComparisonTable**: Shows real population, growth rates, and estimated migration (calculated from growth %)
- **VisitorComparisonTable**: Fetches visa data from /api/visa, shows welcome scores and digital nomad visa availability
- All tables use data source indicators (Modeled Estimates badge, Live Data indicator)

### Data Quality System (Cost of Living)
- **Three-tier confidence scoring**:
  - High (95): Curated Numbeo research data for 55+ major cities - shown as "Verified" badge (green)
  - Medium (70): Validated API data or regional estimates - shown as "Good" badge (blue)
  - Low (45): Unvalidated regional estimates for unknown cities - shown as "Regional" badge (yellow)
- **Regional estimate fallback**: Uses economic tier multipliers (tier1_advanced, tier2_developing, tier3_low_income, tier4_very_low)
- **City name normalization**: Maps variants like "New York City" → "New York" for accurate data lookup
- **Confidence badges**: Each city column in CostComparisonTable shows data quality badge with data-testid="badge-confidence-{cityId}"
- **Data legend**: Shows explanation of badge meanings (Verified = Numbeo research, Good = Validated API, Regional = Baseline estimate)

### UI Dependencies
- **Radix UI**: Accessible component primitives (dialog, dropdown, tabs, etc.)
- **Lucide React**: Icon library
- **class-variance-authority**: Component variant management
- **embla-carousel-react**: Carousel functionality
- **react-day-picker**: Calendar component
- **vaul**: Drawer component
- **recharts**: Data visualization charts

### Development Tools
- **Drizzle Kit**: Database migrations (`npm run db:push`)
- **Replit plugins**: Error overlay, cartographer, dev banner for Replit environment