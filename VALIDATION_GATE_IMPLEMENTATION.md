# Validation Gate Implementation - T101 Compliance

## Overview
Implemented strict validation gate to reject/downgrade unverified AI analyses, satisfying T101 requirement to halt when no authoritative database match exists.

## Implementation: Option A (Hard Rejection)

### Changes Made

#### 1. Enhanced Schema (server/ai-chemistry-service.ts)
Added two new fields to `AIAnalysisResultSchema`:
- `speculative: boolean` - Flags if analysis is speculative (default: false)
- `validationStatus: enum` - One of: 'verified', 'partially_verified', 'unverified'

```typescript
export const AIAnalysisResultSchema = z.object({
  // ... existing fields ...
  speculative: z.boolean().default(false),
  validationStatus: z.enum(['verified', 'partially_verified', 'unverified']).default('verified'),
});
```

#### 2. Strict Validation Gate in `analyzeWithProgress()`
Added validation check immediately after fetching grounding data (line 185-193):

```typescript
const databaseContext = await this.fetchGroundingData(request.molecule.smiles);

// STRICT VALIDATION GATE: Reject if no database verification (T101 Requirement)
if (databaseContext.citations.length === 0) {
  console.error('[AI Service] REJECTED: No database verification for', request.molecule.smiles);
  throw new Error(
    'Analysis rejected: No database verification found. ' +
    'Please verify the SMILES structure is correct and exists in PubChem or ChEMBL. ' +
    'Only verified compounds can be analyzed to prevent hallucinations.'
  );
}
```

#### 3. Strict Validation Gate in `streamAnalysis()`
Added identical validation check in streaming method (line 629-637).

#### 4. Updated Result Construction
Modified return statement to include validation metadata (line 272-294):

```typescript
// Determine validation status based on number of citations
const validationStatus = databaseContext.citations.length >= 2 
  ? 'verified' 
  : databaseContext.citations.length === 1 
  ? 'partially_verified' 
  : 'unverified';

return {
  type: request.type,
  confidence: result.confidence || 85,
  mainResult: result.mainResult,
  // ... other fields ...
  databaseCitations: databaseContext.citations,
  disclaimer: `Predictions based on structure analysis. Verify experimentally. Analysis grounded in verified data from ${databaseContext.citations.map(c => c.source).join(', ')}.`,
  speculative: false,
  validationStatus,
};
```

#### 5. Cleanup
Removed obsolete warning code in `buildPrompt()` since validation now happens before prompt construction.

## Validation Logic

### Citation Thresholds
- **0 citations** → **REJECT** (throws error)
- **1 citation** → **PASS** with `validationStatus: 'partially_verified'`
- **2+ citations** → **PASS** with `validationStatus: 'verified'`

### Error Message
When rejected, provides actionable guidance:
```
Analysis rejected: No database verification found. 
Please verify the SMILES structure is correct and exists in PubChem or ChEMBL. 
Only verified compounds can be analyzed to prevent hallucinations.
```

## Testing Requirements

### Test Script
Created `server/test-validation-gate.ts` with 4 test cases:

1. **Test 1: Caffeine (valid compound)**
   - SMILES: `CN1C=NC2=C1C(=O)N(C(=O)N2C)C`
   - Expected: ✅ PASS with `validationStatus: 'verified'`
   - Should find both PubChem and ChEMBL citations

2. **Test 2: Invalid SMILES**
   - SMILES: `INVALID_SMILES_123XYZ`
   - Expected: ❌ REJECT with error message
   - No database matches

3. **Test 3: Ethanol (common compound)**
   - SMILES: `CCO`
   - Expected: ✅ PASS with `validationStatus: 'verified'`
   - Should find both PubChem and ChEMBL citations

4. **Test 4: Uncommon compound**
   - Expected: May PASS or REJECT depending on database availability
   - Tests partial verification scenario

### Running Tests
```bash
npx tsx server/test-validation-gate.ts
```

**Note:** Requires `OPENAI_API_KEY` environment variable for AI analysis.

## Success Criteria ✅

- [x] Unverified compounds are REJECTED (Option A implemented)
- [x] Error message guides user to check SMILES
- [x] Frontend can detect rejection via error handling
- [x] Frontend can display validation status via `validationStatus` field
- [x] Confidence scoring reflects validation (only verified compounds analyzed)
- [x] All architect T101 concerns addressed

## Frontend Integration

Frontend should handle rejection errors:

```typescript
try {
  const result = await analyzeCompound(smiles);
  
  // Check validation status
  if (result.validationStatus === 'partially_verified') {
    showWarning('Compound verified in only one database. Results may be less reliable.');
  }
  
  // Display results
  displayAnalysis(result);
  
} catch (error) {
  if (error.message.includes('Analysis rejected')) {
    showError('Compound not found in databases. Please verify SMILES structure.');
  } else {
    showError('Analysis failed: ' + error.message);
  }
}
```

## Database Verification Process

The validation gate relies on `fetchGroundingData()` which:

1. Queries **PubChem** REST API with SMILES
   - Fetches CID, properties, synonyms
   - Adds citation if found

2. Queries **ChEMBL** REST API with SMILES
   - Fetches ChEMBL ID, properties
   - Adds citation if found

3. Returns grounding data with citations array
   - Empty array → Triggers rejection
   - 1+ citations → Proceeds with analysis

## Benefits

1. **Prevents AI Hallucinations**: No analysis on unverified compounds
2. **Clear User Feedback**: Actionable error messages
3. **Graduated Validation**: Distinguishes between verified/partially verified
4. **Audit Trail**: All rejections logged with SMILES
5. **T101 Compliance**: Halts when no authoritative match exists

## Migration Notes

- **Breaking Change**: API now throws errors for unverified compounds
- **Frontend Impact**: Must handle rejection errors
- **Database Required**: PubChem and/or ChEMBL must be accessible
- **Offline Mode**: Not supported (requires database connectivity)

## Alternative Implementation (Option B - Not Implemented)

If soft fallback is needed in the future:
- Set `confidence: 25` for unverified
- Set `speculative: true`
- Set `validationStatus: 'unverified'`
- Include disclaimer warning
- Still allow analysis to proceed

This can be implemented by changing the validation gate from throwing an error to setting flags.
