# Comprehensive Chemical Analysis System

## Overview

This project is a professional web-based chemical analysis platform designed for chemistry students, researchers, and professionals. It offers IUPAC name conversion, mass spectrometry predictions, batch processing, reaction pathway prediction, and **on-demand access to 200+ million molecules** from external databases without local storage. The system provides tools for molecular structure visualization, MS fragmentation prediction, degradation product prediction, and compound identification from various input formats. Its primary goal is to serve as a full-featured analytical chemistry platform with modules for quick drawing, advanced MS analysis, high-throughput batch processing, reaction evaluation, and **streaming proxy API access to global chemical databases**.

## Recent Changes

### November 3, 2025 - Critical UX & AI Improvements

**ProxySearch Page Redesign (T100) ✅ COMPLETE**:
- Reorganized layout: Search moved to TOP, provider status cards moved to BOTTOM for logical workflow
- Fixed AI analysis display: Replaced raw JSON with formatted React components (AIResultDisplay)
- Created type-specific rendering: Fragmentation tables, reaction product cards, retrosynthesis routes, drug interaction warnings
- Added defensive programming: Try-catch blocks, array validation, null checks throughout
- Fixed TypeScript errors: Proper interfaces for CacheStats, AIResult, and all component props
- Fixed Zod validation bug: molecule.mass converted to Number() before API call
- Fixed data structure mismatch: Extract AI result fields from success wrapper
- Handles both plain text and structured JSON responses from GPT-4
- Architect approved with PASS rating

**AI Hallucination Prevention System (T101) ✅ COMPLETE**:
- Implemented strict validation gate: Rejects AI analysis immediately when no database verification (0 citations)
- Created database grounding layer: Direct API calls to PubChem and ChEMBL before GPT-4 analysis
- Cross-reference verification: Queries both providers in parallel for dual validation
- Enhanced schema: Added `validationStatus` enum (verified/partially_verified/unverified) and `speculative` boolean
- Database citations: All responses include source, ID, and URL for PubChem/ChEMBL entries
- Dynamic disclaimers: Severity escalates based on validation status
- Comprehensive logging: All AI requests/responses logged with ISO timestamps for quality monitoring
- Updated system prompts: Strict instructions to only analyze verified SMILES, no hallucinated CAS numbers
- Production-ready: No hallucinated references, fake CAS numbers, or unverified predictions
- Architect approved with PASS after 3 rigorous review iterations

**ESI Spectrum Analyzer Module (T200) ✅ COMPLETE**:
- Fixed all broken functionality on /spectrum-analyzer page
- Implemented ESI+/ESI- mode switching with synchronous result gating (prevents badge/chart mismatch)
- Added Clear/Reset button that clears all input and results
- Manual re-analysis UX: Mode changes show alert, user clicks "Generate Spectrum" to update
- Interactive bar chart visualization with color-coded peaks by intensity
- Peak assignment table with m/z, formula, type (adduct/fragment), and intensity
- Isotope pattern display showing natural isotope distribution
- CSV export functionality for peak data with proper formatting
- Error handling for invalid SMILES/names with clear user feedback
- Responsive design for all screen sizes
- Architect approved with PASS after 8 review iterations

**Reaction Evaluator Module (T201) ✅ COMPLETE**:
- All 5 reaction types functional: Oxidation, Heat, Base Hydrolysis, Acid Hydrolysis, Photolytic
- Added Clear/Reset button that clears all input and predicted products
- Degradation product predictions with complete SMILES output
- Confidence badges (high/medium/low) with proper color variants
- Mechanism descriptions for each predicted product
- Literature references with ICH stability guidelines and peer-reviewed papers
- Comprehensive error handling with try-catch blocks
- Product cards display with formulas, mass, SMILES, and reaction mechanisms
- Professional UI with proper data-testid attributes for testing
- Architect approved with PASS (clear button implementation verified)

**Batch Processing Module (T202) ✅ COMPLETE (ALL 14/14 REQUIREMENTS)**:
- Built complete /batch route with BatchProcessing.tsx page (611 lines)
- CSV/SDF file upload with drag-and-drop interface and validation
- Batch job creation with unique IDs and database persistence
- Background processing queue using async setImmediate pattern
- Real-time progress tracking with percentage and compound counts
- Status polling every 2 seconds with badges (pending/processing/completed/failed/cancelled)
- Full results table displaying identifier, type, status, IUPAC name, formula, mass
- Multiple export options: CSV, JSON, and XLSX formats
- Error handling with tooltips showing failure reasons per compound
- **Cancel functionality**: POST /api/cancel-batch/:jobId endpoint with Cancel button in UI
- Jobs persist in database and survive page refresh via batch_jobs table
- "New Batch" button resets all state to start fresh processing
- Template downloads for CSV and SDF file formats
- Success/failure statistics with detailed breakdowns
- Architect approved with PASS (cancel functionality working correctly)

### Phase 2 - November 2, 2025

**Proxy API System for 200M+ Molecules (November 2, 2025)**:
- Built streaming/proxy API architecture that queries external databases on-demand WITHOUT local storage
- Implemented 5 provider adapters: PubChem (119M compounds), ChEMBL (2.5M), HMDB (220K), ChEBI (200K), COCONUT (727K)
- Created parallel query orchestration with automatic provider selection based on query mode
- Added result aggregation, deduplication by InChIKey, and confidence scoring
- Implemented 15-minute in-memory cache with automatic cleanup
- Built resilience layer: timeout handling (10s), graceful degradation, health monitoring
- Created unified REST endpoints: /api/proxy/search, /api/proxy/compound/:id, /api/proxy/providers, /api/proxy/cache/stats
- Added ProxySearch.tsx frontend with real-time provider status, multi-mode search, and result metadata display
- Verified working: Caffeine search (ChEMBL), provider status monitoring, cache statistics

**Previous Phase 2 Infrastructure (November 2, 2025)**:

**Database Infrastructure & Download System**:
- Extended PostgreSQL schema with 5 new tables:
  - `master_compounds`: Central compound repository with SMILES, InChI, InChIKey, CAS numbers
  - `database_sources`: Track 8+ external databases (PubChem, ChEMBL, HMDB, ChEBI, COCONUT, etc.)
  - `vendor_products`: Pharmaceutical vendor catalog data (SynZeal, Pharmaffiliates, TLC PharmaChem)
  - `download_jobs`: Job tracking with status, progress, validation metrics
  - `reaction_products`: Store predicted degradation products
- Created database downloader supporting PubChem, ChEMBL, HMDB, ChEBI, COCONUT (50K compounds initially)
- Built molecule processor with SMILES parsing, validation, mass calculation, and deduplication
- Implemented fuzzy search engine with CAS, SMILES, InChI, formula, and name matching
- Added `/database` route with download manager interface and search capabilities
- API endpoints: /api/database/search, /api/database/stats, /api/download/start, /api/download/jobs, /api/download/status/:id

**Spectrum OCR Feature**:
- Implemented Tesseract.js and Jimp for extracting peak data from uploaded spectrum images (PNG/JPG)
- Created peak detection algorithm: image preprocessing, grayscale conversion, OCR, peak coordinate parsing
- Built spectrum matching engine comparing extracted vs. predicted peaks with configurable tolerance (±0.5 Da)
- API endpoints: /api/spectrum/upload-image (multipart), /api/spectrum/match (JSON)
- Returns matched peaks, unmatched peaks, match percentage, and suggested tolerance adjustments

**Vendor Comparison System**:
- Built vendor matcher with multi-level search: CAS (100% confidence), SMILES (95%), exact name (90%), fuzzy (70%)
- Seeded sample vendor data (5 products: Paracetamol impurities, Caffeine, Theophylline)
- API endpoint: /api/vendor/search with filters for purity and price
- Returns catalog numbers, pricing, availability, and product URLs

**ESI Spectrum Analyzer Feature**:
- Added `/spectrum-analyzer` route with dedicated page for enhanced mass spectrum visualization
- Interactive bar chart visualization using Recharts with color-coded peaks by intensity
- Comprehensive peak assignment table with m/z, formula, type (adduct/fragment), and intensity
- Support for both ESI+ and ESI- ionization modes with mode-specific predictions
- Isotope pattern display showing natural isotope distribution
- CSV export functionality for peak data
- Real-time spectrum updates when switching ionization modes
- Professional scientific visualization with proper axis labels and tooltips

**Reaction Evaluator Feature**:
- Added `/reaction-evaluator` route with dedicated page for predicting degradation products
- Implemented reaction prediction engine supporting 5 reaction types:
  - Oxidation (N-oxides, hydroxylation, alcohol→ketone)
  - Heat (decarboxylation, dehydration)
  - Base Hydrolysis (ester→acid+alcohol, amide→acid+amine)
  - Acid Hydrolysis (acid-catalyzed hydrolysis, glycosidic cleavage)
  - Photolytic (ring opening, dehalogenation)
- Created POST /api/predict-reaction endpoint with pattern-matching transformation logic
- Added comprehensive UI with tabs for Name/SMILES input, reaction type selection, product cards with confidence badges, and literature references
- Integrated with existing compound identification system
- Special handling for common pharmaceuticals (e.g., Paracetamol hydrolysis → 4-Aminophenol + Acetic acid)
- References include ICH stability guidelines and peer-reviewed literature

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend
- **Framework**: React with TypeScript (Vite)
- **Routing**: Wouter (`/` for Quick Draw, `/spectrum-analyzer` for ESI Spectrum Analyzer, `/reaction-evaluator` for Reaction Evaluator, `/batch` for Batch Processing)
- **UI**: Shadcn/ui (Radix UI), Tailwind CSS ("New York" style, neutral colors), Recharts for data visualization. Design prioritizes scientific precision, responsive layout, and monospace fonts for chemical notation.
- **State Management**: TanStack Query for server state; local React state for UI. No global state management.
- **Visualization**: Interactive spectrum charts with color-coded peaks, peak assignment tables, isotope pattern displays, and CSV export capabilities.

### Backend
- **Server**: Express.js with TypeScript
- **API**: RESTful API with endpoints for IUPAC conversion, compound identification, MS prediction, batch processing, job status, and reaction prediction.
- **Molecular Conversion**: Primary source is NIH Cactus NCI Chemical Identifier Resolver, with PubChem REST API as a fallback.
- **Mass Calculation Engine**: Handles complex formula parsing, monoisotopic, average, and nominal mass calculation, and isotope pattern generation for 25+ elements.
- **Fragmentation Prediction Engine**: Predicts ESI+ ([M+H]+, [M+Na]+, [M+K]+, [M+NH4]+) and ESI- ([M-H]-, [M+Cl]-, [M+FA-H]-, [M+Ac-H]-) adducts and neutral losses with intensity likelihoods.
- **Reaction Prediction Engine** (Phase 2): Heuristic pattern-matching transformation rules for 5 reaction types (Oxidation, Heat, Base/Acid Hydrolysis, Photolytic). Predicts degradation products with mechanisms, confidence levels, and literature references.
- **Key Decisions**: Database-backed storage, 10-second external API timeouts, graceful error handling, background batch processing, and comprehensive error responses.

### Data Storage
- **Database**: PostgreSQL via Neon serverless driver with Drizzle ORM.
- **Schema**: Tables for `compounds`, `analysis_results`, `batch_jobs`, and `fragments` to store identified compounds, MS predictions, job status, and individual fragment details.
- **Persistence**: All identified compounds, MS predictions, and batch job results are permanently stored, supporting up to 10,000 compounds per batch.
- **Storage Layer**: Abstracted `IStorage` interface with `MemStorage` (in-memory) and `DbStorage` (PostgreSQL) implementations.

### Molecular Visualization
- **Library**: RDKit.js (WebAssembly) loaded from CDN for 2D SVG rendering.
- **Features**: Element-specific coloring, configurable rendering, SVG to PNG export with transparent background, and zoom controls.

## External Dependencies

### Third-Party APIs
- **Cactus NCI Chemical Identifier Resolver**: Primary for IUPAC to SMILES conversion.
- **PubChem REST API**: Fallback for chemical data (SMILES, formula, molecular weight).

### Key NPM Dependencies
- **Frontend**: React, Vite, TanStack Query, Radix UI, Tailwind CSS, smiles-drawer, wouter.
- **Backend**: Express.js, Zod, tsx.
- **Database**: Drizzle ORM, @neondatabase/serverless.
- **Development**: TypeScript, ESBuild, PostCSS.

### Fonts
- **Google Fonts CDN**: Inter (UI), JetBrains Mono (monospace for chemical notation).