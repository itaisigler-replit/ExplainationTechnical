import { aiChemistryService } from './ai-chemistry-service';

async function testHallucinationFixes() {
  console.log('\n=== Testing AI Hallucination Prevention Fixes ===\n');

  // Test 1: Caffeine - should get BOTH PubChem and ChEMBL citations
  console.log('Test 1: Caffeine (valid compound - should find in both databases)');
  console.log('SMILES: CN1C=NC2=C1C(=O)N(C(=O)N2C)C');
  console.log('Expected: PubChem CID 2519 AND ChEMBL CHEMBL113\n');

  const caffeineResult = await aiChemistryService['fetchGroundingData']('CN1C=NC2=C1C(=O)N(C(=O)N2C)C');
  
  console.log('Results:');
  console.log('- PubChem CID:', caffeineResult.pubchemCID || 'NOT FOUND');
  console.log('- ChEMBL ID:', caffeineResult.chemblID || 'NOT FOUND');
  console.log('- Verified Name:', caffeineResult.verifiedName || 'NOT FOUND');
  console.log('- Citations Count:', caffeineResult.citations.length);
  console.log('- Citations:', JSON.stringify(caffeineResult.citations, null, 2));
  
  const test1Pass = 
    caffeineResult.pubchemCID === '2519' && 
    caffeineResult.chemblID?.includes('CHEMBL') &&
    caffeineResult.citations.length === 2 &&
    caffeineResult.citations.some(c => c.source === 'PubChem') &&
    caffeineResult.citations.some(c => c.source === 'ChEMBL');
  
  console.log('\n✓ Test 1:', test1Pass ? 'PASSED ✅' : 'FAILED ❌');
  console.log('  - Found PubChem:', caffeineResult.citations.some(c => c.source === 'PubChem') ? '✅' : '❌');
  console.log('  - Found ChEMBL:', caffeineResult.citations.some(c => c.source === 'ChEMBL') ? '✅' : '❌');
  console.log('  - Both providers distinct:', caffeineResult.citations.length === 2 ? '✅' : '❌');

  // Test 2: Fake SMILES - should trigger validation warning
  console.log('\n\nTest 2: Invalid SMILES (should trigger validation warning)');
  console.log('SMILES: FAKE_INVALID_SMILES_XYZ123');
  console.log('Expected: Empty citations array, validation warning\n');

  const fakeResult = await aiChemistryService['fetchGroundingData']('FAKE_INVALID_SMILES_XYZ123');
  
  console.log('Results:');
  console.log('- PubChem CID:', fakeResult.pubchemCID || 'NOT FOUND');
  console.log('- ChEMBL ID:', fakeResult.chemblID || 'NOT FOUND');
  console.log('- Citations Count:', fakeResult.citations.length);
  
  const test2Pass = fakeResult.citations.length === 0;
  console.log('\n✓ Test 2:', test2Pass ? 'PASSED ✅' : 'FAILED ❌');
  console.log('  - No citations when invalid:', fakeResult.citations.length === 0 ? '✅' : '❌');

  // Test 3: Disclaimer changes based on validation status
  console.log('\n\nTest 3: Disclaimer severity (testing validation gate)\n');

  // Mock a request with valid caffeine data
  const validRequest = {
    type: 'fragmentation' as const,
    molecule: {
      smiles: 'CN1C=NC2=C1C(=O)N(C(=O)N2C)C',
      name: 'Caffeine',
    },
    streamResponse: false,
  };

  console.log('Building prompt with VALID data (caffeine)...');
  const validPrompt = aiChemistryService['buildPrompt'](validRequest, caffeineResult);
  const hasWarningInValid = validPrompt.includes('⚠️ WARNING');
  console.log('- Contains validation warning:', hasWarningInValid ? '❌ (should not)' : '✅ (correct)');

  console.log('\nBuilding prompt with INVALID data (fake SMILES)...');
  const invalidPrompt = aiChemistryService['buildPrompt'](validRequest, fakeResult);
  const hasWarningInInvalid = invalidPrompt.includes('⚠️ WARNING');
  console.log('- Contains validation warning:', hasWarningInInvalid ? '✅ (correct)' : '❌ (should have warning)');

  const test3Pass = !hasWarningInValid && hasWarningInInvalid;
  console.log('\n✓ Test 3:', test3Pass ? 'PASSED ✅' : 'FAILED ❌');

  // Test 4: Verify disclaimer text
  console.log('\n\nTest 4: Disclaimer text updates\n');

  // Simulate the disclaimer logic from analyzeWithProgress
  const validDisclaimer = caffeineResult.citations.length > 0
    ? `Predictions based on structure analysis. Verify experimentally. Analysis grounded in verified data from ${caffeineResult.citations.map(c => c.source).join(', ')}.`
    : `WARNING: No database verification found. All predictions are speculative and MUST be validated experimentally before use.`;

  const invalidDisclaimer = fakeResult.citations.length > 0
    ? `Predictions based on structure analysis. Verify experimentally. Analysis grounded in verified data from ${fakeResult.citations.map(c => c.source).join(', ')}.`
    : `WARNING: No database verification found. All predictions are speculative and MUST be validated experimentally before use.`;

  console.log('Valid compound disclaimer:', validDisclaimer);
  console.log('\nInvalid compound disclaimer:', invalidDisclaimer);

  const test4Pass = 
    validDisclaimer.includes('PubChem') &&
    validDisclaimer.includes('ChEMBL') &&
    invalidDisclaimer.includes('WARNING');

  console.log('\n✓ Test 4:', test4Pass ? 'PASSED ✅' : 'FAILED ❌');
  console.log('  - Valid has provider citations:', validDisclaimer.includes('PubChem') && validDisclaimer.includes('ChEMBL') ? '✅' : '❌');
  console.log('  - Invalid has WARNING:', invalidDisclaimer.includes('WARNING') ? '✅' : '❌');

  // Summary
  console.log('\n\n=== TEST SUMMARY ===');
  console.log('Test 1 (Dual provider query):', test1Pass ? '✅ PASSED' : '❌ FAILED');
  console.log('Test 2 (Validation warning):', test2Pass ? '✅ PASSED' : '❌ FAILED');
  console.log('Test 3 (Validation gate):', test3Pass ? '✅ PASSED' : '❌ FAILED');
  console.log('Test 4 (Disclaimer updates):', test4Pass ? '✅ PASSED' : '❌ FAILED');

  const allPassed = test1Pass && test2Pass && test3Pass && test4Pass;
  console.log('\nOverall:', allPassed ? '✅ ALL TESTS PASSED' : '❌ SOME TESTS FAILED');

  return allPassed;
}

testHallucinationFixes()
  .then((success) => {
    process.exit(success ? 0 : 1);
  })
  .catch((error) => {
    console.error('Test execution failed:', error);
    process.exit(1);
  });
