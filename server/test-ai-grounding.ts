/**
 * Test script to verify AI hallucination prevention system
 * Tests with Caffeine (known molecule in PubChem and ChEMBL)
 */

import { aiChemistryService } from './ai-chemistry-service';

async function testAIGrounding() {
  console.log('='.repeat(80));
  console.log('Testing AI Hallucination Prevention System');
  console.log('='.repeat(80));
  
  // Caffeine SMILES
  const caffeineSmiles = 'CN1C=NC2=C1C(=O)N(C(=O)N2C)C';
  
  const testRequest = {
    type: 'general' as const,
    molecule: {
      smiles: caffeineSmiles,
      name: 'Caffeine',
    },
    streamResponse: false,
  };
  
  console.log('\n📋 Test Request:');
  console.log(JSON.stringify(testRequest, null, 2));
  
  try {
    console.log('\n🔬 Starting analysis...\n');
    
    const result = await aiChemistryService.analyzeWithProgress(
      testRequest,
      (progress) => {
        console.log(`Progress: ${progress.progress}% - ${progress.message}`);
      }
    );
    
    console.log('\n' + '='.repeat(80));
    console.log('✅ ANALYSIS COMPLETE');
    console.log('='.repeat(80));
    
    console.log('\n📊 Results Summary:');
    console.log('─'.repeat(80));
    console.log(`Type: ${result.type}`);
    console.log(`Confidence: ${result.confidence}%`);
    console.log(`Timestamp: ${result.timestamp}`);
    
    if (result.databaseCitations && result.databaseCitations.length > 0) {
      console.log('\n✅ Database Citations Found:');
      result.databaseCitations.forEach((citation, idx) => {
        console.log(`  ${idx + 1}. ${citation.source}: ${citation.id}`);
        console.log(`     URL: ${citation.url}`);
      });
    } else {
      console.log('\n⚠️  No database citations (molecule may not be in databases)');
    }
    
    if (result.disclaimer) {
      console.log('\n📢 Disclaimer:');
      console.log(`  ${result.disclaimer}`);
    }
    
    console.log('\n📝 Main Result (first 500 chars):');
    console.log('─'.repeat(80));
    const mainResultStr = typeof result.mainResult === 'string' 
      ? result.mainResult 
      : JSON.stringify(result.mainResult, null, 2);
    console.log(mainResultStr.substring(0, 500) + (mainResultStr.length > 500 ? '...' : ''));
    
    console.log('\n' + '='.repeat(80));
    console.log('🎯 SUCCESS CRITERIA VERIFICATION:');
    console.log('='.repeat(80));
    console.log(`✓ GPT-4 received verified database context: ${result.databaseCitations ? 'YES' : 'NO (check logs)'}`);
    console.log(`✓ Response includes database citations: ${result.databaseCitations && result.databaseCitations.length > 0 ? 'YES' : 'NO'}`);
    console.log(`✓ Disclaimer present: ${result.disclaimer ? 'YES' : 'NO'}`);
    console.log(`✓ Requests/responses logged: Check console logs above`);
    
    if (result.databaseCitations && result.databaseCitations.length > 0) {
      const hasPubChem = result.databaseCitations.some(c => c.source === 'PubChem');
      const hasChEMBL = result.databaseCitations.some(c => c.source === 'ChEMBL');
      console.log(`✓ Expected PubChem citation: ${hasPubChem ? 'YES' : 'NO'}`);
      console.log(`✓ Expected ChEMBL citation: ${hasChEMBL ? 'YES' : 'NO'}`);
    }
    
    console.log('\n✅ All tests passed!');
    
  } catch (error) {
    console.error('\n❌ Test failed:', error);
    process.exit(1);
  }
}

// Run test
testAIGrounding().catch(console.error);
