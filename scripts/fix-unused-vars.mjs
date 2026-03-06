/**
 * Batch fix unused-variable ESLint warnings.
 * 
 * Strategy:
 *   1. Unused IMPORTS  → remove the specifier (or the whole line if it's the only one)
 *   2. Unused variables/assignments → prefix with _
 *   3. Unused catch-block bindings → remove the binding
 *   4. Unused eslint-disable directives → remove the comment
 *
 * Run:  node scripts/fix-unused-vars.mjs
 */

import fs from 'fs';
import path from 'path';

// ── All fixes extracted from the build log ──────────────────────────────
// Format:  [file, line, identifier, kind]
// kind = 'import' | 'var' | 'catch' | 'directive' | 'import-remove-line'

const fixes = [
    // ── app/(site)/agent-setup/page.tsx ──
    ['app/(site)/agent-setup/page.tsx', 21, 'AlertCircle', 'import'],
    ['app/(site)/agent-setup/page.tsx', 27, 'showSuccess', 'import'],
    ['app/(site)/agent-setup/page.tsx', 45, 'progressIndex', 'var'],
    ['app/(site)/agent-setup/page.tsx', 47, 'analysisResult', 'var'],
    ['app/(site)/agent-setup/page.tsx', 65, 'pollJobStatus', 'var'],
    ['app/(site)/agent-setup/page.tsx', 379, 'handlePersonaSubmit', 'var'],

    // ── app/(site)/blog/[slug]/page.tsx ──
    ['app/(site)/blog/[slug]/page.tsx', 54, 'Clock', 'import'],
    ['app/(site)/blog/[slug]/page.tsx', 83, 'readTime', 'var'],

    // ── app/(site)/dashboard/create/page.tsx ──
    ['app/(site)/dashboard/create/page.tsx', 7, 'LayoutDashboard', 'import'],
    ['app/(site)/dashboard/create/page.tsx', 7, 'X', 'import'],
    ['app/(site)/dashboard/create/page.tsx', 7, 'AlertCircle', 'import'],
    ['app/(site)/dashboard/create/page.tsx', 8, 'showSuccess', 'import'],
    ['app/(site)/dashboard/create/page.tsx', 15, 'CardDescription', 'import'],
    ['app/(site)/dashboard/create/page.tsx', 23, 'SUGGESTED_FUNCTIONS', 'import'],
    ['app/(site)/dashboard/create/page.tsx', 35, 'router', 'var'],
    ['app/(site)/dashboard/create/page.tsx', 472, 'icons', 'var'],

    // ── app/(site)/dashboard/layout.tsx ──
    ['app/(site)/dashboard/layout.tsx', 3, 'ChevronDown', 'import'],
    ['app/(site)/dashboard/layout.tsx', 5, 'DynamicPageTitle', 'import'],
    ['app/(site)/dashboard/layout.tsx', 9, 'redirect', 'import'],

    // ── app/(site)/demo/page.tsx ──
    ['app/(site)/demo/page.tsx', 3, 'Button', 'import'],
    ['app/(site)/demo/page.tsx', 4, 'Input', 'import'],
    ['app/(site)/demo/page.tsx', 5, 'Textarea', 'import'],
    ['app/(site)/demo/page.tsx', 6, 'Label', 'import'],
    ['app/(site)/demo/page.tsx', 7, 'Sparkles', 'import'],
    ['app/(site)/demo/page.tsx', 7, 'ArrowRight', 'import'],

    // ── app/(site)/embed/chat/[agentId]/page.tsx ──
    ['app/(site)/embed/chat/[agentId]/page.tsx', 20, 'supabase', 'var'],

    // ── app/(site)/invite/[token]/page.tsx ──
    ['app/(site)/invite/[token]/page.tsx', 5, 'CheckCircle2', 'import'],

    // ── app/(site)/login/page.tsx ──
    ['app/(site)/login/page.tsx', 9, 'Mail', 'import'],
    ['app/(site)/login/page.tsx', 9, 'ArrowRight', 'import'],

    // ── app/(site)/onboarding/page.tsx ──
    ['app/(site)/onboarding/page.tsx', 6, 'Card', 'import'],
    ['app/(site)/onboarding/page.tsx', 6, 'CardContent', 'import'],

    // ── app/(site)/try/page.tsx ──
    ['app/(site)/try/page.tsx', 7, 'LayoutDashboard', 'import'],
    ['app/(site)/try/page.tsx', 7, 'X', 'import'],
    ['app/(site)/try/page.tsx', 7, 'AlertCircle', 'import'],
    ['app/(site)/try/page.tsx', 8, 'showSuccess', 'import'],
    ['app/(site)/try/page.tsx', 17, 'CardDescription', 'import'],
    ['app/(site)/try/page.tsx', 25, 'SUGGESTED_FUNCTIONS', 'import'],
    ['app/(site)/try/page.tsx', 478, 'icons', 'var'],
    ['app/(site)/try/page.tsx', 831, 'redirectUrl', 'var'],

    // ── app/api/chat/route.ts ──
    ['app/api/chat/route.ts', 3, 'config', 'import'],

    // ── app/api/debug/embeddings/route.ts ──
    ['app/api/debug/embeddings/route.ts', 122, 'availableFunctions', 'var'],

    // ── app/api/ingest/route.ts ──
    ['app/api/ingest/route.ts', 3, 'z', 'import'],
    ['app/api/ingest/route.ts', 7, 'config', 'import'],

    // ── app/api/v2/agents/route.ts ──
    ['app/api/v2/agents/route.ts', 98, 'e', 'catch'],

    // ── app/api/v2/agents/test/questions/route.ts ──
    ['app/api/v2/agents/test/questions/route.ts', 6, 'logger', 'import'],

    // ── app/api/v2/analytics/route.ts ──
    ['app/api/v2/analytics/route.ts', 9, 'AIAgentService', 'import'],
    ['app/api/v2/analytics/route.ts', 212, 'timeRange', 'var'],

    // ── app/api/v2/chat/route.ts ──
    ['app/api/v2/chat/route.ts', 230, 'validRoles', 'var'],

    // ── app/api/v2/crm/route.ts ──
    ['app/api/v2/crm/route.ts', 171, 'request', 'param'],

    // ── app/api/v2/jobs/[jobId]/route.ts ──
    ['app/api/v2/jobs/[jobId]/route.ts', 134, 'scrapingProgress', 'var'],
    ['app/api/v2/jobs/[jobId]/route.ts', 144, 'processingProgress', 'var'],

    // ── app/api/v2/leads/route.ts ──
    ['app/api/v2/leads/route.ts', 7, 'AIAgentService', 'import'],

    // ── app/api/v2/webhooks/route.ts ──
    ['app/api/v2/webhooks/route.ts', 76, 'e', 'catch'],

    // ── components/agents/AgentCard.tsx ──
    ['components/agents/AgentCard.tsx', 49, 'router', 'var'],

    // ── components/agents/AgentChatPage.tsx ──
    ['components/agents/AgentChatPage.tsx', 5, 'Message', 'import'],
    ['components/agents/AgentChatPage.tsx', 15, 'Sparkles', 'import'],
    ['components/agents/AgentChatPage.tsx', 15, 'ShieldCheck', 'import'],
    ['components/agents/AgentChatPage.tsx', 15, 'Heart', 'import'],
    ['components/agents/AgentChatPage.tsx', 15, 'LayoutGrid', 'import'],
    ['components/agents/AgentChatPage.tsx', 26, 'getContrastColor', 'import'],
    ['components/agents/AgentChatPage.tsx', 26, 'BrandTheme', 'import'],
    ['components/agents/AgentChatPage.tsx', 26, 'hexToRgbString', 'import'],
    ['components/agents/AgentChatPage.tsx', 26, 'lightenHex', 'import'],
    ['components/agents/AgentChatPage.tsx', 117, 'welcomeMessage', 'var'],
    ['components/agents/AgentChatPage.tsx', 179, 'headerStyle', 'var'],

    // ── components/agents/AgentInterface.tsx ──
    ['components/agents/AgentInterface.tsx', 13, 'AlertCircle', 'import'],
    ['components/agents/AgentInterface.tsx', 20, 'Layout', 'import'],
    ['components/agents/AgentInterface.tsx', 22, 'Eye', 'import'],
    ['components/agents/AgentInterface.tsx', 31, 'Tooltip', 'import'],
    ['components/agents/AgentInterface.tsx', 31, 'TooltipContent', 'import'],
    ['components/agents/AgentInterface.tsx', 31, 'TooltipProvider', 'import'],
    ['components/agents/AgentInterface.tsx', 31, 'TooltipTrigger', 'import'],
    ['components/agents/AgentInterface.tsx', 32, 'Tabs', 'import'],
    ['components/agents/AgentInterface.tsx', 32, 'TabsContent', 'import'],
    ['components/agents/AgentInterface.tsx', 32, 'TabsList', 'import'],
    ['components/agents/AgentInterface.tsx', 32, 'TabsTrigger', 'import'],

    // ── components/agents/AgentKnowledgeBase.tsx ──
    ['components/agents/AgentKnowledgeBase.tsx', 21, 'Badge', 'import'],
    ['components/agents/AgentKnowledgeBase.tsx', 79, 'trackingUrl', 'var'],
    ['components/agents/AgentKnowledgeBase.tsx', 233, 'error', 'catch'],

    // ── components/agents/AgentPageWithProgress.tsx ──
    ['components/agents/AgentPageWithProgress.tsx', 14, 'agentId', 'param'],

    // ── components/agents/AgentRecentConversations.tsx ──
    ['components/agents/AgentRecentConversations.tsx', 9, 'cn', 'import'],
    ['components/agents/AgentRecentConversations.tsx', 17, 'DialogDescription', 'import'],

    // ── components/agents/AgentSettings.tsx ──
    ['components/agents/AgentSettings.tsx', 24, 'setName', 'var'],

    // ── components/agents/FilterBar.tsx ──
    ['components/agents/FilterBar.tsx', 3, 'ChevronDown', 'import'],
    ['components/agents/FilterBar.tsx', 4, 'Button', 'import'],

    // ── components/agents/ScrapingProgressLoader.tsx ──
    ['components/agents/ScrapingProgressLoader.tsx', 5, 'CheckCircle2', 'import'],
    ['components/agents/ScrapingProgressLoader.tsx', 5, 'Globe', 'import'],

    // ── components/analytics/AnalyticsChart.tsx ──
    ['components/analytics/AnalyticsChart.tsx', 27, 'CustomTooltip', 'var'],

    // ── components/analytics/PremiumActivityFeed.tsx ──
    ['components/analytics/PremiumActivityFeed.tsx', 3, 'useEffect', 'import'],
    ['components/analytics/PremiumActivityFeed.tsx', 3, 'useRef', 'import'],
    ['components/analytics/PremiumActivityFeed.tsx', 3, 'useState', 'import'],
    ['components/analytics/PremiumActivityFeed.tsx', 6, 'Avatar', 'import'],
    ['components/analytics/PremiumActivityFeed.tsx', 6, 'AvatarFallback', 'import'],
    ['components/analytics/PremiumActivityFeed.tsx', 6, 'AvatarImage', 'import'],
    ['components/analytics/PremiumActivityFeed.tsx', 42, 'getBadgeVariant', 'var'],

    // ── components/analytics/RealtimeAnalyticsBoard.tsx ──
    ['components/analytics/RealtimeAnalyticsBoard.tsx', 13, 'Users', 'import'],
    ['components/analytics/RealtimeAnalyticsBoard.tsx', 13, 'MessageSquare', 'import'],
    ['components/analytics/RealtimeAnalyticsBoard.tsx', 13, 'Zap', 'import'],
    ['components/analytics/RealtimeAnalyticsBoard.tsx', 13, 'UserPlus', 'import'],
    ['components/analytics/RealtimeAnalyticsBoard.tsx', 41, 'initialAgents', 'param'],
    ['components/analytics/RealtimeAnalyticsBoard.tsx', 47, 'loading', 'var'],

    // ── components/analytics/LiveActivityChart.tsx ──
    ['components/analytics/LiveActivityChart.tsx', 12, 'YAxis', 'import'],

    // ── components/billing/PaymentMethodCard.tsx ──
    ['components/billing/PaymentMethodCard.tsx', 3, 'CardDescription', 'import'],

    // ── components/billing/RealtimeBilling.tsx ──
    ['components/billing/RealtimeBilling.tsx', 28, 'usage', 'var'],
    ['components/billing/RealtimeBilling.tsx', 29, 'usageError', 'var'],

    // ── components/chat/ChatWidget.tsx ──
    ['components/chat/ChatWidget.tsx', 9, 'Image', 'import'],

    // ── components/dashboard/RealtimeAgentList.tsx ──
    ['components/dashboard/RealtimeAgentList.tsx', 8, 'Bot', 'import'],
    ['components/dashboard/RealtimeAgentList.tsx', 8, 'ArrowRight', 'import'],
    ['components/dashboard/RealtimeAgentList.tsx', 18, 'AvatarImage', 'import'],
    ['components/dashboard/RealtimeAgentList.tsx', 48, 'payload', 'param'],

    // ── components/dashboard/RealtimeStats.tsx ──
    ['components/dashboard/RealtimeStats.tsx', 159, 'StatCard', 'var'],

    // ── components/dashboard/RealtimeTrafficChart.tsx ──
    ['components/dashboard/RealtimeTrafficChart.tsx', 7, 'cn', 'import'],

    // ── components/dashboard/TeamSwitcher.tsx ──
    ['components/dashboard/TeamSwitcher.tsx', 7, 'Users', 'import'],
    ['components/dashboard/TeamSwitcher.tsx', 35, 'userName', 'var'],
    ['components/dashboard/TeamSwitcher.tsx', 45, 'refreshOrgs', 'var'],

    // ── components/marketing/AISearchLanding.tsx ──
    ['components/marketing/AISearchLanding.tsx', 24, 'Search', 'import'],
    ['components/marketing/AISearchLanding.tsx', 60, 'currentSlide', 'var'],
    ['components/marketing/AISearchLanding.tsx', 89, 'handleCreateAgent', 'var'],

    // ── components/marketing/HowItWorks.tsx ──
    ['components/marketing/HowItWorks.tsx', 4, 'CheckCircle2', 'import'],

    // ── components/marketing/Pricing.tsx ──
    ['components/marketing/Pricing.tsx', 5, 'Info', 'import'],

    // ── components/marketing/PricingFAQ.tsx ──
    ['components/marketing/PricingFAQ.tsx', 4, 'Sparkles', 'import'],

    // ── components/Navbar.tsx ──
    ['components/Navbar.tsx', 11, 'Button', 'import'],

    // ── components/profile/PreferencesSection.tsx ──
    ['components/profile/PreferencesSection.tsx', 5, 'ChevronDown', 'import'],

    // ── components/settings/AllowedDomainsCard.tsx ──
    ['components/settings/AllowedDomainsCard.tsx', 6, 'Plus', 'import'],

    // ── components/settings/OrgInfoCard.tsx ──
    ['components/settings/OrgInfoCard.tsx', 7, 'updateSettings', 'import'],
    ['components/settings/OrgInfoCard.tsx', 14, 'Image', 'import'],

    // ── components/settings/SecurityAccessCard.tsx ──
    ['components/settings/SecurityAccessCard.tsx', 16, 'setCurrentEmail', 'var'],

    // ── components/team/CreateOrgModal.tsx ──
    ['components/team/CreateOrgModal.tsx', 7, 'Check', 'import'],
    ['components/team/CreateOrgModal.tsx', 21, 'supabase', 'var'],

    // ── components/team/InviteMemberModal.tsx ──
    ['components/team/InviteMemberModal.tsx', 6, 'UserPlus', 'import'],

    // ── components/ui/animated-grid-pattern.tsx ──
    ['components/ui/animated-grid-pattern.tsx', 31, 'repeatDelay', 'var'],

    // ── components/ui/AnimatedGridPattern.tsx ──
    ['components/ui/AnimatedGridPattern.tsx', 31, 'repeatDelay', 'var'],

    // ── components/UrlInputForm.tsx ──
    ['components/UrlInputForm.tsx', 4, 'ArrowRight', 'import'],
    ['components/UrlInputForm.tsx', 7, 'Input', 'import'],

    // ── lib/actions/agents.ts ──
    ['lib/actions/agents.ts', 517, 'checkUserRole', 'var'],
    ['lib/actions/agents.ts', 1132, 'e', 'catch'],
    ['lib/actions/agents.ts', 1398, 'error', 'var'],

    // ── lib/actions/dev.ts ──
    ['lib/actions/dev.ts', 3, 'createClient', 'import'],

    // ── lib/actions/files.ts ──
    ['lib/actions/files.ts', 64, 'uploadData', 'var'],

    // ── lib/actions/knowledge-base.ts ──
    ['lib/actions/knowledge-base.ts', 59, 'fileError', 'var'],

    // ── lib/actions/organization.ts ──
    ['lib/actions/organization.ts', 4, 'createServiceClient', 'import'],
    ['lib/actions/organization.ts', 647, 'error', 'catch'],

    // ── lib/actions/settings.ts ──
    ['lib/actions/settings.ts', 95, null, 'directive'],

    // ── lib/services/aiAgent.ts ──
    ['lib/services/aiAgent.ts', 568, 'isValidPhone', 'var'],

    // ── lib/services/cache.ts ──
    ['lib/services/cache.ts', 3, 'logger', 'import'],
    ['lib/services/cache.ts', 4, 'Database', 'import'],

    // ── lib/services/comprehensiveTester.ts ──
    ['lib/services/comprehensiveTester.ts', 647, 'results', 'param'],

    // ── lib/services/crmService.ts ──
    ['lib/services/crmService.ts', 554, '_leadData', 'var'],
    ['lib/services/crmService.ts', 555, '_agentName', 'var'],

    // ── lib/services/embeddings.ts ──
    ['lib/services/embeddings.ts', 623, '_supabase', 'var'],

    // ── lib/utils/logger.ts ──
    ['lib/utils/logger.ts', 32, 'levelName', 'var'],
];

const ROOT = process.cwd();

// Group fixes by file
const byFile = new Map();
for (const [file, line, id, kind] of fixes) {
    if (!byFile.has(file)) byFile.set(file, []);
    byFile.get(file).push({ line, id, kind });
}

let totalFixed = 0;
let filesFixed = 0;

for (const [relPath, entries] of byFile) {
    const absPath = path.join(ROOT, relPath);
    if (!fs.existsSync(absPath)) {
        console.log(`⚠️  SKIP (not found): ${relPath}`);
        continue;
    }

    let content = fs.readFileSync(absPath, 'utf-8');
    const lines = content.split('\n');
    let changed = false;

    // Sort by line descending so edits don't shift indices
    const sorted = [...entries].sort((a, b) => b.line - a.line);

    for (const { line, id, kind } of sorted) {
        const idx = line - 1;
        if (idx < 0 || idx >= lines.length) continue;
        const original = lines[idx];

        if (kind === 'directive') {
            // Remove unused eslint-disable directives
            if (original.includes('eslint-disable')) {
                lines[idx] = '';
                changed = true;
                totalFixed++;
                console.log(`  ✓ ${relPath}:${line} removed eslint-disable directive`);
            }
            continue;
        }

        if (kind === 'import') {
            // Remove unused import specifier
            const specifierRegex = new RegExp(`\\b${id}\\b\\s*,?\\s*`);

            // Check if this import has multiple specifiers or just this one
            if (original.match(new RegExp(`{[^}]*\\b${id}\\b[^}]*}`))) {
                // Named import — remove just this specifier
                let newLine = original;

                // Try to remove "id, " first (specifier followed by comma)
                newLine = newLine.replace(new RegExp(`\\b${id}\\b\\s*,\\s*`), '');

                if (newLine === original) {
                    // Try to remove ", id" (specifier preceded by comma)
                    newLine = newLine.replace(new RegExp(`,\\s*\\b${id}\\b`), '');
                }

                if (newLine === original) {
                    // Only specifier — try removing just the word
                    newLine = newLine.replace(new RegExp(`\\b${id}\\b`), '');
                }

                // Check if the import is now empty: import {  } from '...'
                if (newLine.match(/{\s*}/)) {
                    // Remove the entire line
                    lines[idx] = '';
                } else {
                    // Clean up any double spaces
                    newLine = newLine.replace(/,\s*}/, ' }').replace(/{\s*,/, '{ ');
                    lines[idx] = newLine;
                }
                changed = true;
                totalFixed++;
                console.log(`  ✓ ${relPath}:${line} removed import '${id}'`);
            } else if (original.match(new RegExp(`import\\s+${id}\\s+from`)) ||
                original.match(new RegExp(`import\\s+\\*\\s+as\\s+${id}`))) {
                // Default or namespace import — remove entire line
                lines[idx] = '';
                changed = true;
                totalFixed++;
                console.log(`  ✓ ${relPath}:${line} removed import line for '${id}'`);
            } else {
                // Type import or other pattern
                const typeImportMatch = original.match(new RegExp(`\\btype\\s+{[^}]*\\b${id}\\b[^}]*}`));
                if (typeImportMatch) {
                    let newLine = original;
                    newLine = newLine.replace(new RegExp(`\\b${id}\\b\\s*,?\\s*`), '');
                    if (newLine === original) {
                        newLine = newLine.replace(new RegExp(`,\\s*\\b${id}\\b`), '');
                    }
                    if (newLine.match(/{\s*}/)) {
                        lines[idx] = '';
                    } else {
                        lines[idx] = newLine;
                    }
                    changed = true;
                    totalFixed++;
                    console.log(`  ✓ ${relPath}:${line} removed type import '${id}'`);
                } else {
                    console.log(`  ⚠️  ${relPath}:${line} could not auto-remove import '${id}'`);
                }
            }
            continue;
        }

        if (kind === 'catch') {
            // Remove catch binding: catch (e) → catch
            const catchRe = /catch\s*\(\s*\w+\s*\)/;
            if (catchRe.test(original)) {
                lines[idx] = original.replace(catchRe, 'catch');
                changed = true;
                totalFixed++;
                console.log(`  ✓ ${relPath}:${line} removed catch binding '${id}'`);
            }
            continue;
        }

        if (kind === 'var') {
            // Prefix with underscore if not already prefixed
            if (id && !id.startsWith('_')) {
                // For destructured: const [foo, setFoo] → const [_foo, _setFoo]
                // For simple: const foo = ... → const _foo = ...
                // For let: let foo = ... → let _foo = ...
                const wordBoundary = new RegExp(`\\b${id}\\b`);
                if (wordBoundary.test(original)) {
                    lines[idx] = original.replace(wordBoundary, `_${id}`);
                    changed = true;
                    totalFixed++;
                    console.log(`  ✓ ${relPath}:${line} prefixed '${id}' → '_${id}'`);
                }
            }
            continue;
        }

        if (kind === 'param') {
            // Prefix parameter/destructured prop with underscore
            if (id && !id.startsWith('_')) {
                const wordBoundary = new RegExp(`\\b${id}\\b`);
                if (wordBoundary.test(original)) {
                    lines[idx] = original.replace(wordBoundary, `_${id}`);
                    changed = true;
                    totalFixed++;
                    console.log(`  ✓ ${relPath}:${line} prefixed param '${id}' → '_${id}'`);
                }
            }
            continue;
        }
    }

    if (changed) {
        // Remove consecutive empty lines that resulted from removed imports
        let result = lines.join('\n');
        result = result.replace(/\n{3,}/g, '\n\n');
        fs.writeFileSync(absPath, result, 'utf-8');
        filesFixed++;
        console.log(`✅ Fixed ${relPath}`);
    }
}

console.log(`\n🎯 Done! Fixed ${totalFixed} issues across ${filesFixed} files.`);
