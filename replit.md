# IUPAC Molecule Structure Drawer

## Overview

This is a web-based scientific tool that converts IUPAC chemical names into visual molecular structure drawings. The application allows chemistry students and professionals to input chemical nomenclature and receive rendered 2D molecular structures along with chemical properties like molecular formulas, weights, and SMILES notation.

The application is designed as a single-page utility tool focused on clarity and scientific precision, following Material Design principles for data-dense scientific applications.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework**: React with TypeScript using Vite as the build tool

**UI Component System**: 
- Shadcn/ui component library built on Radix UI primitives
- Tailwind CSS for styling with custom design tokens
- "New York" style variant with neutral base color scheme
- Design follows Material Design + Scientific Visualization Principles

**State Management**:
- TanStack Query (React Query) for server state management
- Local React state (useState) for UI state like zoom levels and form inputs
- No global state management library - kept intentionally simple for single-page utility

**Key Design Decisions**:
- Single-page application (SPA) with minimal routing (home + 404)
- Client-side rendering only (RSC disabled)
- Scientific precision prioritized over visual flourish
- Monospace fonts (JetBrains Mono) for chemical formulas and SMILES notation
- Responsive layout with mobile-first approach

### Backend Architecture

**Server Framework**: Express.js with TypeScript

**API Design**: RESTful API with a single primary endpoint
- `POST /api/convert-iupac` - Converts IUPAC names to molecular structures

**Molecular Structure Conversion**:
- Primary data source: Cactus NCI Chemical Identifier Resolver
- Fallback data source: PubChem REST API
- Failover strategy: If Cactus fails, automatically tries PubChem
- Returns SMILES notation plus metadata (molecular formula, weight)

**Key Technical Decisions**:
- Stateless API calls - no persistent storage required
- 10-second timeout on external API calls to prevent hanging
- Error handling with graceful degradation between data sources
- ESM module format throughout

### Data Storage Solutions

**Database**: Drizzle ORM configured for PostgreSQL (via Neon serverless driver)

**Current State**: 
- Database schema defined but not actively used
- Storage layer exists as placeholder (`MemStorage` class)
- All molecule conversions are stateless API calls
- No user data, history, or caching persisted

**Rationale**: The application is designed as a pure conversion utility. Every IUPAC-to-structure conversion is a fresh API call to external chemistry databases. This keeps the application simple and avoids data staleness issues.

**Future Considerations**: Database infrastructure is in place for potential features like:
- User accounts and saved molecules
- Conversion history
- Custom molecule libraries
- Rate limiting and caching

### Molecular Visualization

**Library**: RDKit.js (version 2025.03.4) - WebAssembly-based molecular toolkit

**Implementation**:
- Loaded from CDN (unpkg.com) for simplicity and reliability
- SVG-based 2D structure rendering for crisp, scalable graphics
- Element-specific color scheme for scientific accuracy
- Configurable rendering parameters: width 800px, height 600px, bond line width
- Export functionality: SVG to PNG conversion with transparent background option
- Zoom controls: scale transform applied to SVG container

**Design Choices**:
- CDN loading avoids Vite WebAssembly configuration complexity
- SVG rendering provides better quality than canvas at all zoom levels
- Proper memory management with mol.delete() to prevent leaks
- Light background optimized for scientific documentation

## External Dependencies

### Third-Party APIs

**Cactus NCI Chemical Identifier Resolver**
- Primary service for IUPAC to SMILES conversion
- Endpoint: `https://cactus.nci.nih.gov/chemical/structure/{name}/smiles`
- Free, no authentication required
- 10-second timeout configured

**PubChem REST API**
- Fallback service for chemical data
- Provides SMILES, molecular formula, and molecular weight
- Endpoint: `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/{name}/property/...`
- Free, no authentication required
- 10-second timeout configured

### Key NPM Dependencies

**Frontend**:
- React 18+ with TypeScript
- Vite for build tooling
- TanStack Query for API state management
- Radix UI primitives for accessible components
- Tailwind CSS for styling
- smiles-drawer for molecular rendering
- wouter for lightweight routing

**Backend**:
- Express.js web framework
- Zod for runtime validation
- tsx for TypeScript execution

**Database** (provisioned but unused):
- Drizzle ORM
- @neondatabase/serverless for PostgreSQL connectivity

**Development**:
- TypeScript compiler
- ESBuild for server bundling
- PostCSS with Autoprefixer

### Fonts

**Google Fonts CDN**:
- Inter (weights: 400, 500, 600, 700) - Primary UI font
- JetBrains Mono (weights: 400, 500, 600) - Monospace for chemical notation

### Build & Deployment

**Development**: Vite dev server with HMR
- Replit-specific plugins for error overlay and dev banner
- Cartographer plugin for code mapping

**Production Build**:
- Vite builds client to `dist/public`
- ESBuild bundles server to `dist/index.js`
- Static file serving from built client directory

**Environment Requirements**:
- Node.js (ESM support required)
- DATABASE_URL environment variable (defined in drizzle config but not actively used)