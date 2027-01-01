import assert from 'node:assert/strict';
import { runDocumentIntelligence } from '../src/services/document-intelligence/extractor';
import {
  runStageAProductUnderstanding,
  runStageBInformationArchitecture,
  runStageCUserFlows,
  runStageDScreenInventory,
  runStageEScreenSpecifications,
} from '../src/services/planning/pipeline';
import { generateSharedDesignSystem, wrapInSharedPortalShell } from '../src/services/design-system/generator';
import { assembleScreenContext, findAffectedScreensByRequirementChange } from '../src/services/context-manager';
import { runDesignQACorrection } from '../src/services/design-qa';
import { runVisualViewportQA } from '../src/services/design-qa/visual';
import { executeModelRequest, redactSecrets } from '../src/services/model-gateway';
import {
  storeEncryptedCredential,
  resolveDecryptedCredential,
  deleteEncryptedCredential,
} from '../src/services/credentials/vault';
import fs from 'node:fs';
import path from 'node:path';

async function main() {
  // Scenario A: 24-page Construction Materials Marketplace PRD
  const pages = Array.from({ length: 24 }, (_, idx) => {
    const p = idx + 1;
    if (p <= 8) {
      return {
        pageNumber: p,
        text: `# ${p}. Buyer Portal — Module ${p}\nRole: Buyer\n- Buyer can browse construction materials catalog on page ${p}\n- Buyer can submit RFQ with delivery pincode and quantity`,
      };
    }
    if (p <= 16) {
      return {
        pageNumber: p,
        text: `# ${p}. Supplier Portal — Module ${p}\nRole: Supplier\n- Supplier can manage cement, steel, and aggregates inventory on page ${p}\n- Supplier can respond to buyer RFQs with unit pricing`,
      };
    }
    return {
      pageNumber: p,
      text: `# ${p}. Admin Portal — Module ${p}\nRole: Admin\n- Admin must verify supplier GST and trade licenses on page ${p}\n- Admin can audit marketplace orders and escrow payouts`,
    };
  });

  const docIntel = await runDocumentIntelligence({
    fileName: 'Construction-Marketplace-24p.pdf',
    format: 'pdf',
    rawText: pages.map((p) => p.text).join('\n'),
    pages,
  });

  assert.equal(docIntel.totalPages, 24, 'Expected 24 pages parsed');
  assert.equal(docIntel.coverage.coveragePercent, 100, 'Expected 100% section coverage');
  assert.ok(docIntel.requirements.length >= 24, 'Expected >= 24 extracted requirements');
  assert.ok(docIntel.roles.includes('Buyer'), 'Expected Buyer role');
  assert.ok(docIntel.roles.includes('Supplier'), 'Expected Supplier role');
  assert.ok(docIntel.roles.includes('Admin'), 'Expected Admin role');

  // Scenario B & C: Role-Based IA, User Flows, Inventory, Specs, Shared Design System
  const understanding = await runStageAProductUnderstanding(docIntel);
  const ia = await runStageBInformationArchitecture(understanding, docIntel);
  const flows = await runStageCUserFlows(ia, docIntel);
  const inventory = runStageDScreenInventory(ia, docIntel);
  const specs = runStageEScreenSpecifications(inventory, ia, flows, docIntel);
  const designSystem = generateSharedDesignSystem(understanding, ia, 'dark');

  assert.ok(inventory.screens.length >= 10, `Expected >= 10 screens, got ${inventory.screens.length}`);
  assert.ok(ia.portals.some((p) => p.userRole === 'Buyer'), 'Missing Buyer portal');
  assert.ok(ia.portals.some((p) => p.userRole === 'Supplier'), 'Missing Supplier portal');
  assert.ok(ia.portals.some((p) => p.userRole === 'Admin'), 'Missing Admin portal');

  // Scenario C & F: Shared Shell + Context Assembly + Design QA across all generated screens
  for (const item of inventory.screens.slice(0, 12)) {
    const spec = specs.find((s) => s.screenId === item.screenId)!;
    const ctx = assembleScreenContext({
      screen: item,
      understanding,
      requirements: docIntel.requirements,
      ia,
      flows,
      spec,
      designSystem,
    });
    const html = wrapInSharedPortalShell({
      designSystem,
      portalLayout: ctx.portalLayout,
      screenName: item.screenName,
      breadcrumb: spec.breadcrumbHierarchy,
      innerHtml: `<div><button data-screen="${item.screenName}">Action</button></div>`,
      productName: understanding.productName,
    });
    const qa = runDesignQACorrection({ screen: item, html, ia });
    assert.equal(qa.status, 'passed', `Screen ${item.screenName} failed QA: ${qa.issues.map((i) => i.message).join('; ')}`);
  }

  // Scenario D & E: Model Gateway BYOK billing isolation & secret redaction
  await assert.rejects(
    () =>
      executeModelRequest({
        providerId: 'OpenRouter',
        modelId: 'z-ai/glm-5.3:free',
        accessMode: 'byok',
        apiKey: '',
        taskType: 'planning',
        messages: [{ role: 'user', content: 'hi' }],
      }),
    /BYOK key missing/
  );
  assert.equal(redactSecrets('Authorization: Bearer sk-1234567890abcdef'), 'Authorization: Bearer sk-***REDACTED***');

  // Scenario: Encrypted BYOK Credential Vault
  const testSecret = 'sk-test-vault-secret-987654321';
  const stored = await storeEncryptedCredential('OpenRouter', testSecret);
  assert.ok(stored.credentialRef.startsWith('cred_openrouter_'));
  assert.ok(!stored.masked.includes('987654321'));
  const vaultRaw = fs.readFileSync(path.join(process.cwd(), '.popoi-vault.json'), 'utf8');
  assert.ok(!vaultRaw.includes(testSecret), 'Raw API key must never be stored in plaintext');
  assert.equal(await resolveDecryptedCredential(stored.credentialRef), testSecret);
  deleteEncryptedCredential(stored.credentialRef);

  // Scenario: Selective requirement-change impact
  const firstReqId = docIntel.requirements[0].id;
  const impact = findAffectedScreensByRequirementChange({
    changedRequirementIds: [firstReqId],
    inventory: inventory.screens,
    specs,
    flows,
  });
  assert.ok(impact.affectedScreenIds.length >= 1 && impact.affectedScreenIds.length < inventory.screens.length);

  // Scenario G: Multi-viewport Visual QA check
  const sampleHtml = wrapInSharedPortalShell({
    designSystem,
    portalLayout: designSystem.portalLayouts[0],
    screenName: inventory.screens[0].screenName,
    breadcrumb: ['Home'],
    innerHtml: '<div>Test Content</div>',
    productName: understanding.productName,
  });
  const visualReport = await runVisualViewportQA(sampleHtml);
  assert.ok(visualReport.mode === 'playwright' || visualReport.mode === 'unavailable');

  console.log('ALL_PIPELINE_TESTS_PASSED', {
    pages: docIntel.totalPages,
    requirements: docIntel.requirements.length,
    roles: docIntel.roles,
    portals: ia.portals.length,
    screens: inventory.screens.length,
    flows: flows.flows.length,
    affectedForReq1: impact.affectedScreenIds.length,
    visualQaMode: visualReport.mode,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
