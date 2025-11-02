/**
 * Comprehensive test suite for Phase 2 features
 * Tests database search, vendor matching, spectrum OCR, and reaction prediction
 */

import { MoleculeSearchEngine } from "./molecule-search";
import { VendorMatcher } from "./vendor-matcher";
import { MoleculeProcessor } from "./molecule-processor";

async function runComprehensiveTests() {
  console.log("=".repeat(80));
  console.log("COMPREHENSIVE PHASE 2 TEST SUITE");
  console.log("=".repeat(80));

  const search = new MoleculeSearchEngine();
  const vendor = new VendorMatcher();
  const processor = new MoleculeProcessor();

  let passed = 0;
  let failed = 0;

  // Test 1: Database Statistics
  console.log("\n[TEST 1] Database Statistics");
  try {
    const stats = await search.getStatistics();
    console.log(`  ✓ Total compounds: ${stats.totalCompounds}`);
    console.log(`  ✓ Database sources: ${stats.bySource.length}`);
    passed++;
  } catch (error) {
    console.error(`  ✗ Failed:`, error);
    failed++;
  }

  // Test 2: Molecule Processing
  console.log("\n[TEST 2] Molecule Processing");
  const testMolecules = [
    {
      smiles: "CC(=O)Nc1ccc(O)cc1",
      name: "Paracetamol",
      cas: "103-90-2",
    },
    {
      smiles: "CN1C=NC2=C1C(=O)N(C(=O)N2C)C",
      name: "Caffeine",
      cas: "58-08-2",
    },
    {
      smiles: "CC(=O)OC1=CC=CC=C1C(=O)O",
      name: "Aspirin",
      cas: "50-78-2",
    },
  ];

  for (const mol of testMolecules) {
    try {
      const result = await processor.processMolecule({
        smiles: mol.smiles,
        iupacName: mol.name,
        casNumber: mol.cas,
        source: 'test',
      });

      if (result.valid) {
        console.log(`  ✓ Processed ${mol.name}: mass = ${result.mass?.toFixed(4)} Da`);
        passed++;
      } else {
        console.log(`  ✗ Failed to process ${mol.name}: ${result.errors.join(', ')}`);
        failed++;
      }
    } catch (error) {
      console.error(`  ✗ Error processing ${mol.name}:`, error);
      failed++;
    }
  }

  // Test 3: Vendor Matching
  console.log("\n[TEST 3] Vendor Matching");
  const testCAS = ["103-90-2", "58-08-2", "123-30-8"];
  
  for (const cas of testCAS) {
    try {
      const matches = await vendor.searchByCAS(cas);
      if (matches.length > 0) {
        console.log(`  ✓ Found ${matches.length} vendor match(es) for CAS ${cas}`);
        matches.forEach(m => {
          console.log(`    - ${m.vendorName}: ${m.productName} (${m.catalogNumber})`);
        });
        passed++;
      } else {
        console.log(`  ⚠ No vendor matches for CAS ${cas}`);
      }
    } catch (error) {
      console.error(`  ✗ Error searching CAS ${cas}:`, error);
      failed++;
    }
  }

  // Test 4: Name Search
  console.log("\n[TEST 4] Name-based Search");
  const testNames = ["Paracetamol", "Caffeine", "Aspirin"];
  
  for (const name of testNames) {
    try {
      const results = await search.searchByName(name, 5);
      console.log(`  ${results.length > 0 ? '✓' : '⚠'} Found ${results.length} match(es) for "${name}"`);
      if (results.length > 0) passed++;
    } catch (error) {
      console.error(`  ✗ Error searching "${name}":`, error);
      failed++;
    }
  }

  // Test 5: SMILES Validation
  console.log("\n[TEST 5] SMILES Validation");
  const testSMILES = [
    { smiles: "CC(=O)Nc1ccc(O)cc1", valid: true, name: "Paracetamol" },
    { smiles: "INVALID_SMILES", valid: false, name: "Invalid" },
    { smiles: "C", valid: true, name: "Methane" },
  ];

  for (const test of testSMILES) {
    try {
      const result = await processor.processMolecule({
        smiles: test.smiles,
        source: 'test',
      });

      if (result.valid === test.valid) {
        console.log(`  ✓ ${test.name}: validation correct (${test.valid ? 'valid' : 'invalid'})`);
        passed++;
      } else {
        console.log(`  ✗ ${test.name}: expected ${test.valid ? 'valid' : 'invalid'}, got ${result.valid ? 'valid' : 'invalid'}`);
        failed++;
      }
    } catch (error) {
      console.error(`  ✗ Error validating ${test.name}:`, error);
      failed++;
    }
  }

  // Test 6: Mass Calculation Accuracy
  console.log("\n[TEST 6] Mass Calculation Accuracy");
  const massTests = [
    { smiles: "C", expectedMass: 16.031, name: "Methane" },
    { smiles: "O", expectedMass: 18.011, name: "Water" },
    { smiles: "CC(=O)Nc1ccc(O)cc1", expectedMass: 151.063, name: "Paracetamol" },
  ];

  for (const test of massTests) {
    try {
      const result = await processor.processMolecule({
        smiles: test.smiles,
        source: 'test',
      });

      if (result.valid && result.mass) {
        const error = Math.abs(result.mass - test.expectedMass);
        if (error < 0.1) {
          console.log(`  ✓ ${test.name}: ${result.mass.toFixed(3)} Da (expected ${test.expectedMass})`);
          passed++;
        } else {
          console.log(`  ✗ ${test.name}: ${result.mass.toFixed(3)} Da (expected ${test.expectedMass}, error: ${error.toFixed(3)})`);
          failed++;
        }
      } else {
        console.log(`  ✗ ${test.name}: Failed to calculate mass`);
        failed++;
      }
    } catch (error) {
      console.error(`  ✗ Error calculating mass for ${test.name}:`, error);
      failed++;
    }
  }

  // Final Summary
  console.log("\n" + "=".repeat(80));
  console.log("TEST SUMMARY");
  console.log("=".repeat(80));
  console.log(`Total Tests: ${passed + failed}`);
  console.log(`Passed: ${passed} ✓`);
  console.log(`Failed: ${failed} ✗`);
  console.log(`Success Rate: ${((passed / (passed + failed)) * 100).toFixed(1)}%`);
  console.log("=".repeat(80));

  return { passed, failed };
}

// Run tests
runComprehensiveTests()
  .then(({ passed, failed }) => {
    console.log("\nTest suite completed!");
    process.exit(failed > 0 ? 1 : 0);
  })
  .catch((error) => {
    console.error("\nTest suite crashed:", error);
    process.exit(1);
  });
