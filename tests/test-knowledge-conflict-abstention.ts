import assert from 'node:assert/strict';
import { MultiTenantRAG } from '../src/lib/rag/multiTenantRAG';
import {
  extractStructuredFacts,
} from '../src/lib/sxie/knowledge/factExtractor';
import {
  canonicalizeFactKey,
  findRelevantKnowledgeConflicts,
  isHighRiskConflict,
  KnowledgeConflictDetector,
} from '../src/lib/sxie/knowledge/conflictDetector';
import { KnowledgeVersioningService } from '../src/lib/sxie/knowledge/versioningService';
import { KnowledgeGraphService } from '../src/lib/sxie/graph/knowledgeGraphService';
import { HybridRetrievalEngine } from '../src/lib/sxie/retrieval/hybridRetrievalEngine';
import { AIContextAssembler } from '../src/lib/ai/contextAssembler';
import { composeSevenLayerSystemPrompt } from '../src/lib/ai/promptComposer';
import { AIProvider } from '../src/lib/ai/provider';

async function main() {
  const orgId = '77777777-7777-4777-8777-777777777777';
  const userId = '88888888-8888-4888-8888-888888888888';

  MultiTenantRAG.clearInMemory();
  KnowledgeConflictDetector.clearMemoryForTests();
  KnowledgeVersioningService.clearMemoryForTests();
  KnowledgeGraphService.clearMemoryForTests();

  try {
    // 1. Canonical slug normalization equates "A consultation" and "Consultation"
    const factsA = extractStructuredFacts('A consultation costs $42.', 'Clinic Price Sheet A');
    const factsB = extractStructuredFacts('Consultation fee: $45.', 'Clinic Price Sheet B');
    const keyA = factsA.facts.find((f) => f.category === 'pricing')?.factKey;
    const keyB = factsB.facts.find((f) => f.category === 'pricing')?.factKey;
    assert.equal(keyA, 'pricing.consultation', 'Leading article stripped cleanly for Fact A');
    assert.equal(keyB, 'pricing.consultation', 'Fact B extracts matching pricing.consultation slug');
    assert.equal(canonicalizeFactKey('pricing.a-consultation'), 'pricing.consultation');
    assert.equal(canonicalizeFactKey('pricing.the-follow-up'), 'pricing.follow-up');
    assert.equal(isHighRiskConflict({ severity: 'medium', factKey: 'pricing.a-consultation' }), true);
    assert.equal(isHighRiskConflict({ severity: 'medium', factKey: 'hours.weekend' }), true);
    assert.equal(isHighRiskConflict({ severity: 'medium', factKey: 'policy.refund' }), true);

    // 2. Semantic stem & document matching across paraphrased queries
    const syntheticConflicts = [
      {
        id: 'conflict-1',
        factKey: 'pricing.a-consultation',
        docAId: 'doc-a',
        docBId: 'doc-b',
        summary: 'Published sources report different values for pricing.a-consultation',
        severity: 'medium' as const,
      },
    ];
    assert.equal(
      findRelevantKnowledgeConflicts(syntheticConflicts, 'What are your prices?').length,
      1,
      'Generic pricing stem catches unspecific pricing questions'
    );
    assert.equal(
      findRelevantKnowledgeConflicts(syntheticConflicts, 'How much is it?', ['doc-a']).length,
      1,
      'Document overlap catches conflicts on generic pricing queries'
    );

    // 3. Full in-memory ingestion -> HybridRetrieval -> AIContextAssembler -> PromptComposer -> AIProvider.executeAgent
    await MultiTenantRAG.ingestDocument({
      userId,
      organizationId: orgId,
      title: 'Standard Consultation Sheet',
      documentType: 'faq',
      content: 'A consultation costs $42.\nFollow-up fee: $25.',
    });
    await MultiTenantRAG.ingestDocument({
      userId,
      organizationId: orgId,
      title: 'Updated Consultation Flyer',
      documentType: 'faq',
      content: 'Consultation fee: $45.',
    });

    const open = await KnowledgeConflictDetector.listOpenConflicts(orgId);
    assert.equal(open.length, 1, 'Conflicting consultation pricing creates exactly one open conflict');
    assert.equal(open[0].factKey, 'pricing.consultation');
    assert.equal(open[0].severity, 'high');

    const retrieval = await HybridRetrievalEngine.retrieve({
      organizationId: orgId,
      query: 'How much does a consultation cost?',
      skipEmbeddings: true,
    });
    assert.equal(retrieval.shouldAbstain, true, 'HybridRetrieval abstains on pricing conflict');
    assert.ok(retrieval.openConflicts.length >= 1, 'HybridRetrieval exposes open conflict');

    const assembled = await AIContextAssembler.assemble({
      userId,
      organizationId: orgId,
      channel: 'Web',
      query: 'What is the consultation fee?',
    });
    assert.equal(assembled.hybridGrounding?.conflictBlocked, true, 'AIContextAssembler marks conflictBlocked');
    assert.equal(assembled.hybridGrounding?.shouldAbstain, true, 'AIContextAssembler triggers shouldAbstain');
    assert.ok((assembled.hybridGrounding?.openConflicts.length ?? 0) >= 1);

    const prompt = composeSevenLayerSystemPrompt({
      role: 'receptionist',
      channel: 'Web',
      tone: 'Friendly',
      assembled,
      customerMessage: 'What is the consultation fee?',
    });
    assert.match(
      prompt.layer5KnowledgeBase,
      /DISPUTED KNOWLEDGE CONFLICTS/,
      'PromptComposer injects explicit conflict notice into LAYER 5'
    );

    const sandboxOut = await AIProvider.executeAgent({
      userId,
      organizationId: orgId,
      role: 'receptionist',
      channel: 'Web',
      customerMessage: 'How much does a consultation cost?',
      simulationOnly: true,
      includeTrace: true,
    });
    assert.equal(sandboxOut.requiresHumanHandoff, true, 'Sandbox requires staff confirmation on conflict');
    assert.equal(sandboxOut.model, 'sxie-conflict-guard', 'Conflict guard blocks unsettled price generation');
    assert.doesNotMatch(sandboxOut.replyText, /\$42|\$45/, 'Sandbox guard never chooses either disputed price');

    // Multilingual Spanish conflict query also triggers conflict guard
    const sandboxEsOut = await AIProvider.executeAgent({
      userId,
      organizationId: orgId,
      role: 'receptionist',
      channel: 'Web',
      customerMessage: '¿Cuánto cuesta una consulta?',
      simulationOnly: true,
      includeTrace: true,
    });
    assert.equal(sandboxEsOut.requiresHumanHandoff, true, 'Spanish conflict query triggers staff confirmation');
    assert.equal(sandboxEsOut.model, 'sxie-conflict-guard', 'Spanish conflict query triggers conflict guard');

    // Clean non-conflicting topic still passes through conflictBlocked === false
    const cleanAssembled = await AIContextAssembler.assemble({
      userId,
      organizationId: orgId,
      channel: 'Web',
      query: 'How much is a follow-up visit?',
    });
    assert.equal(cleanAssembled.hybridGrounding?.conflictBlocked, false, 'Clean topic is not conflict-blocked');

    console.log('PASS: Knowledge conflict canonical normalization, prompt notice, and fail-closed Sandbox guard verified.');
  } finally {
    MultiTenantRAG.clearInMemory();
    KnowledgeConflictDetector.clearMemoryForTests();
    KnowledgeVersioningService.clearMemoryForTests();
    KnowledgeGraphService.clearMemoryForTests();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
