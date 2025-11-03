import { aiChemistryService } from './ai-chemistry-service';

/**
 * Test script to validate the strict validation gate
 * Tests the T101 requirement: Reject unverified AI analyses
 */

async function testValidationGate() {
  console.log('\n=== Testing Validation Gate Implementation ===\n');

  // Test 1: Valid compound with database verification (Caffeine)
  console.log('Test 1: Valid compound (Caffeine - should PASS)');
  try {
    const caffeineSmiles = 'CN1C=NC2=C1C(=O)N(C(=O)N2C)C';
    let progressCount = 0;
    
    const result = await aiChemistryService.analyzeWithProgress(
      {
        type: 'fragmentation',
        molecule: {
          smiles: caffeineSmiles,
          name: 'Caffeine',
        },
        streamResponse: false,
      },
      (progress) => {
        progressCount++;
        if (progressCount <= 3) {
          console.log(`  Progress: ${progress.stage} - ${progress.progress}% - ${progress.message}`);
        }
      }
    );
    
    console.log(`  ✅ PASS: Analysis completed`);
    console.log(`  Validation Status: ${result.validationStatus}`);
    console.log(`  Speculative: ${result.speculative}`);
    console.log(`  Citations: ${result.databaseCitations?.length || 0}`);
    console.log(`  Sources: ${result.databaseCitations?.map(c => c.source).join(', ')}`);
    console.log(`  Confidence: ${result.confidence}`);
  } catch (error) {
    console.log(`  ❌ FAIL: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }

  console.log('\n---\n');

  // Test 2: Invalid SMILES (should REJECT)
  console.log('Test 2: Invalid SMILES (should REJECT)');
  try {
    const invalidSmiles = 'INVALID_SMILES_123XYZ';
    
    const result = await aiChemistryService.analyzeWithProgress(
      {
        type: 'general',
        molecule: {
          smiles: invalidSmiles,
          name: 'Invalid Test',
        },
        streamResponse: false,
      },
      (progress) => {
        // Progress callback
      }
    );
    
    console.log(`  ❌ FAIL: Should have rejected but got result`);
    console.log(`  Validation Status: ${result.validationStatus}`);
  } catch (error) {
    if (error instanceof Error && error.message.includes('Analysis rejected')) {
      console.log(`  ✅ PASS: Correctly rejected`);
      console.log(`  Error message: ${error.message}`);
    } else {
      console.log(`  ⚠️  ERROR: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  console.log('\n---\n');

  // Test 3: Common compound (Ethanol - should PASS)
  console.log('Test 3: Common compound (Ethanol - should PASS)');
  try {
    const ethanolSmiles = 'CCO';
    let progressCount = 0;
    
    const result = await aiChemistryService.analyzeWithProgress(
      {
        type: 'reaction',
        molecule: {
          smiles: ethanolSmiles,
          name: 'Ethanol',
        },
        streamResponse: false,
      },
      (progress) => {
        progressCount++;
        if (progressCount <= 3) {
          console.log(`  Progress: ${progress.stage} - ${progress.progress}% - ${progress.message}`);
        }
      }
    );
    
    console.log(`  ✅ PASS: Analysis completed`);
    console.log(`  Validation Status: ${result.validationStatus}`);
    console.log(`  Speculative: ${result.speculative}`);
    console.log(`  Citations: ${result.databaseCitations?.length || 0}`);
    console.log(`  Sources: ${result.databaseCitations?.map(c => c.source).join(', ')}`);
    console.log(`  Confidence: ${result.confidence}`);
  } catch (error) {
    console.log(`  ❌ FAIL: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }

  console.log('\n---\n');

  // Test 4: Rare/uncommon SMILES (may have partial verification)
  console.log('Test 4: Uncommon compound (may have partial verification)');
  try {
    // A less common compound that might only be in one database
    const uncommonSmiles = 'CC(C)CC(C)C1CCC2C1(CCC3C2CC=C4C3(CCC(C4)O)C)C';
    
    const result = await aiChemistryService.analyzeWithProgress(
      {
        type: 'general',
        molecule: {
          smiles: uncommonSmiles,
          name: 'Test Steroid',
        },
        streamResponse: false,
      },
      (progress) => {
        // Progress callback
      }
    );
    
    console.log(`  ✅ PASS: Analysis completed`);
    console.log(`  Validation Status: ${result.validationStatus}`);
    console.log(`  Speculative: ${result.speculative}`);
    console.log(`  Citations: ${result.databaseCitations?.length || 0}`);
    console.log(`  Sources: ${result.databaseCitations?.map(c => c.source).join(', ')}`);
  } catch (error) {
    if (error instanceof Error && error.message.includes('Analysis rejected')) {
      console.log(`  ⚠️  REJECTED: No database verification found`);
      console.log(`  Error message: ${error.message}`);
    } else {
      console.log(`  ❌ ERROR: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  console.log('\n=== Validation Gate Tests Complete ===\n');
  console.log('Summary:');
  console.log('- Test 1 (Caffeine): Should pass with verified status');
  console.log('- Test 2 (Invalid SMILES): Should reject with error');
  console.log('- Test 3 (Ethanol): Should pass with verified status');
  console.log('- Test 4 (Uncommon): May pass or reject based on database availability');
}

// Run tests
testValidationGate()
  .then(() => {
    console.log('\n✅ All tests completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Test suite failed:', error);
    process.exit(1);
  });
