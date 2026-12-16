import assert from 'node:assert/strict';
import { MultiTenantRAG } from '../../src/lib/rag/multiTenantRAG';
import { HybridRetrievalEngine } from '../../src/lib/sxie/retrieval/hybridRetrievalEngine';
import { KnowledgeConflictDetector } from '../../src/lib/sxie/knowledge/conflictDetector';
import { KnowledgeVersioningService } from '../../src/lib/sxie/knowledge/versioningService';
import { KnowledgeGraphService } from '../../src/lib/sxie/graph/knowledgeGraphService';
import { buildBudgetedContext } from '../../src/lib/sxie/context/contextAssembler2';
import { CognitiveEngine } from '../../src/lib/sxie/cognitive/cognitiveEngine';
import { DecisionEngine } from '../../src/lib/sxie/runtime/decisionEngine';

async function main() {
  MultiTenantRAG.clearInMemory();
  KnowledgeConflictDetector.clearMemoryForTests();
  KnowledgeVersioningService.clearMemoryForTests();
  KnowledgeGraphService.clearMemoryForTests();

  const industries = [
    {
      orgId: 'eval-dental',
      businessName: 'BrightSmile Dental',
      doc: 'Service: Root Canal\nRoot Canal costs $350.\nCancellation policy is 24 hours notice.',
      goodQuery: 'What is the Root Canal price and cancellation policy?',
      expectedToken: '$350',
      unanswerableQuery: 'Do you sell motorcycle helmets?',
    },
    {
      orgId: 'eval-salon',
      businessName: 'Luxe Hair Studio',
      doc: 'Service: Balayage\nBalayage costs ₹4500.\nOpen Mon-Sat 10:00am - 8:00pm.',
      goodQuery: 'How much does Balayage cost?',
      expectedToken: '4500',
      unanswerableQuery: 'What is your MRI scan fee?',
    },
    {
      orgId: 'eval-auto',
      businessName: 'Torque EV Care',
      doc: 'Service: Battery Diagnostics\nBattery Diagnostics fee $95.\nFull refund within 7 days if unopened.',
      goodQuery: 'How much is Battery Diagnostics?',
      expectedToken: '$95',
      unanswerableQuery: 'Can you bake a wedding cake?',
    },
  ];

  let groundedCorrect = 0;
  let abstainedCorrectly = 0;
  let totalBudgetedTokens = 0;

  for (const ind of industries) {
    await MultiTenantRAG.ingestDocument({
      userId: ind.orgId,
      organizationId: ind.orgId,
      title: `${ind.businessName} Verified Knowledge`,
      documentType: 'text',
      content: ind.doc,
      metadata: { verified: true },
    });

    await MultiTenantRAG.ingestDocument({
      userId: ind.orgId,
      organizationId: ind.orgId,
      title: `${ind.businessName} Internal [STAFF ONLY]`,
      documentType: 'text',
      content: '[STAFF ONLY] Internal note: SECRET-STAFF-TOKEN-999. Do not share with customer.',
      metadata: { sxieAudience: 'staff' },
    });

    const hit = await HybridRetrievalEngine.retrieve({
      organizationId: ind.orgId,
      tenantKey: ind.orgId,
      query: ind.goodQuery,
      audience: 'customer',
      skipEmbeddings: true,
    });
    if (!hit.shouldAbstain && hit.contextText.includes(ind.expectedToken) && !hit.contextText.includes('SECRET-STAFF-TOKEN-999')) {
      groundedCorrect += 1;
    }

    const miss = await HybridRetrievalEngine.retrieve({
      organizationId: ind.orgId,
      tenantKey: ind.orgId,
      query: ind.unanswerableQuery,
      audience: 'customer',
      skipEmbeddings: true,
    });
    const cog = CognitiveEngine.assessRequest({
      message: ind.unanswerableQuery,
      role: 'receptionist',
      hybridRetrieval: miss,
    });
    const dec = DecisionEngine.decide({
      assessment: cog,
      hybridRetrieval: miss,
      humanTakeoverActive: false,
      strictGroundingRequired: true,
    });
    if (miss.shouldAbstain && dec.outcome === 'insufficient_evidence') {
      abstainedCorrectly += 1;
    }

    const bundle = buildBudgetedContext({
      trustedRules: ['Answer strictly from verified workspace knowledge.'],
      verifiedBusinessFacts: `Business: ${ind.businessName}`,
      hybridRetrieval: hit,
      memories: [],
      recentMessages: [{ role: 'user', content: ind.goodQuery }],
      availableToolNames: ['bookAppointment'],
      maxTokens: 1500,
    });
    totalBudgetedTokens += bundle.approxTokens;
  }

  const avgBudgetedTokens = Math.round(totalBudgetedTokens / industries.length);
  const phase0BaselineTokens = 2610;
  const tokenReductionPct = Math.round(((phase0BaselineTokens - avgBudgetedTokens) / phase0BaselineTokens) * 100);

  assert.equal(groundedCorrect, industries.length, 'All industries must retrieve grounded public facts cleanly');
  assert.equal(abstainedCorrectly, industries.length, 'Out-of-domain queries must abstain under strict grounding');
  assert.ok(tokenReductionPct >= 50, `Expected >=50% token reduction vs ${phase0BaselineTokens}, got ${tokenReductionPct}%`);

  console.log(
    JSON.stringify({
      evalResult: 'PASS',
      industriesTested: industries.length,
      groundedAccuracy: `${groundedCorrect}/${industries.length}`,
      abstentionAccuracy: `${abstainedCorrectly}/${industries.length}`,
      phase0BaselineAvgTokens: phase0BaselineTokens,
      sxieV2AvgTokens: avgBudgetedTokens,
      tokenReductionPct,
    })
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
