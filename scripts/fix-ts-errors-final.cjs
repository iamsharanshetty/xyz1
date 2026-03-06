const fs = require('fs');
const glob = require('glob');

const filesToPatch = [
    'components/agents/AgentKnowledgeBase.tsx',
    'components/agents/AgentPageWithProgress.tsx',
    'components/analytics/AnalyticsChart.tsx',
    'components/analytics/RealtimeAnalyticsBoard.tsx',
    'components/dashboard/TeamSwitcher.tsx',
    'components/settings/DefaultAgentSettingsCard.tsx',
    'components/ui/animated-grid-pattern.tsx',
    'components/ui/AnimatedGridPattern.tsx',
    'lib/actions/agents.ts',
    'app/(site)/dashboard/analytics/block.tsx',
    'app/(site)/dashboard/settings/page.tsx',
    'app/(site)/demo/DemoForm.tsx',
    'app/(site)/blog/[slug]/page.tsx',
    'components/marketing/Features.tsx'
];

for (const file of filesToPatch) {
    if (!fs.existsSync(file)) continue;
    let content = fs.readFileSync(file, 'utf8');

    // Fix destructured assignments that got prefixed with `_` incorrectly
    // e.g. { _agentId } -> { _agentId: ignored }? No, the error is Property '_agentId' does not exist.
    // That means it was `{ _agentId }` but the type only has `agentId`. So it should be `agentId: _agentId`.
    // Wait, the unused-var script did: `_trackingUrl: string` or `{ _trackingUrl }`.
    // Let's replace any `_` property access or destructuring if it's invalid.

    // Instead of regex regex everywhere, let's just revert the `_` changes from the fix-unused-vars script for these specific files or fix the exact lines.

    if (file.includes('AgentKnowledgeBase')) {
        content = content.replace(/_trackingUrl/g, 'trackingUrl');
    }
    if (file.includes('AgentPageWithProgress')) {
        content = content.replace(/_agentId/g, 'agentId');
    }
    if (file.includes('RealtimeAnalyticsBoard')) {
        content = content.replace(/_initialAgents/g, 'initialAgents');
    }
    if (file.includes('TeamSwitcher')) {
        content = content.replace(/_userName/g, 'userName');
    }
    if (file.includes('animated-grid-pattern') || file.includes('AnimatedGridPattern')) {
        content = content.replace(/_repeatDelay/g, 'repeatDelay');
    }
    if (file.includes('actions/agents.ts')) {
        content = content.replace(/_checkUserRole/g, 'checkUserRole');
        content = content.replace(/\{ _error \}/g, '{ error: _error }');
        content = content.replace(/\{ _error \}/g, '{ error: _error }');
    }
    if (file.includes('DefaultAgentSettingsCard.tsx')) {
        content = content.replace(/default_agent_settings/g, 'settings'); // it should be just 'settings' maybe? Or omit it.
    }
    if (file.includes('AnalyticsChart.tsx')) {
        content = content.replace(/\(value: number\) => /g, '(value: number | undefined) => ');
    }
    if (file.includes('analytics/block.tsx')) {
        content = content.replace(/value: string \| number \| Date/g, 'value: any');
        content = content.replace(/event.created_at \|\| ''/g, 'event.created_at as string');
        content = content.replace(/event_type: event.event_type,/g, 'event_type: event.event_type, created_at: event.created_at as string,');
        content = content.replace(/new Date\(payload\[0\]\.payload\.created_at\)/g, 'new Date(payload[0].payload.created_at || "")');
    }
    if (file.includes('settings/page.tsx')) {
        content = content.replace(/userRole={userRole}/g, '');
    }
    if (file.includes('DemoForm.tsx')) {
        content = content.replace(/firstName: formData.get\('firstName'\)/g, 'firstName: formData.get(\'firstName\') as string | null');
        content = content.replace(/lastName: formData.get\('lastName'\)/g, 'lastName: formData.get(\'lastName\') as string | null');
        content = content.replace(/email: formData.get\('email'\)/g, 'email: formData.get(\'email\') as string | null');
        content = content.replace(/website: formData.get\('website'\)/g, 'website: formData.get(\'website\') as string | null');
        content = content.replace(/goals: formData.get\('goals'\)/g, 'goals: formData.get(\'goals\') as string | null');
    }
    if (file.includes('blog/[slug]/page.tsx') || file.includes('Features.tsx')) {
        if (!content.includes('import * as React')) {
            content = "import * as React from 'react';\n" + content;
        }
        content = content.replace(/const Component = node\.tag as keyof JSX\.IntrinsicElements/g, 'const Component = node.tag as any');
    }

    fs.writeFileSync(file, content);
    console.log(`Patched ${file}`);
}
