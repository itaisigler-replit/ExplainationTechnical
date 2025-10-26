# Comprehensive Chemical Analysis System

## Overview

This project is a professional web-based chemical analysis platform designed for chemistry students, researchers, and professionals. It offers IUPAC name conversion, mass spectrometry predictions, batch processing, and comprehensive chemical data analysis. The system provides tools for molecular structure visualization, MS fragmentation prediction, and compound identification from various input formats. Its primary goal is to serve as a full-featured analytical chemistry platform with modules for quick drawing, advanced MS analysis, and high-throughput batch processing.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend
- **Framework**: React with TypeScript (Vite)
- **Routing**: Wouter (`/` for Quick Draw, `/analysis` for Advanced Analysis, `/batch` for Batch Processing)
- **UI**: Shadcn/ui (Radix UI), Tailwind CSS ("New York" style, neutral colors), Recharts for data visualization. Design prioritizes scientific precision, responsive layout, and monospace fonts for chemical notation.
- **State Management**: TanStack Query for server state; local React state for UI. No global state management.

### Backend
- **Server**: Express.js with TypeScript
- **API**: RESTful API with endpoints for IUPAC conversion, compound identification, MS prediction, batch processing, and job status.
- **Molecular Conversion**: Primary source is NIH Cactus NCI Chemical Identifier Resolver, with PubChem REST API as a fallback.
- **Mass Calculation Engine**: Handles complex formula parsing, monoisotopic, average, and nominal mass calculation, and isotope pattern generation for 25+ elements.
- **Fragmentation Prediction Engine**: Predicts ESI+ ([M+H]+, [M+Na]+, [M+K]+, [M+NH4]+) and ESI- ([M-H]-, [M+Cl]-, [M+FA-H]-, [M+Ac-H]-) adducts and neutral losses with intensity likelihoods.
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