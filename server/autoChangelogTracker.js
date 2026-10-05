class AutoChangelogTracker {
    changes = [];
    // Track a new change - DISABLED for business operations, only manual entries
    trackChange(change) {
        // Disabled automatic tracking to prevent business operations from appearing in changelog
        // Only actual system updates should be tracked manually
        console.log(`[AUTO-CHANGELOG] Tracking disabled: ${change.title}`);
        return;
    }
    // Get all tracked changes
    getChanges() {
        return [...this.changes];
    }
    // Clear all changes
    clearChanges() {
        this.changes = [];
    }
    // Create a changelog entry from tracked changes
    async createChangelogEntry(version, userId) {
        if (this.changes.length === 0) {
            throw new Error('No changes to track');
        }
        const { db } = await import('./db');
        const { changeLogs, insertChangeLogSchema } = await import('@shared/schema');
        // Determine primary type and impact
        const hasFeatures = this.changes.some(c => c.type === 'feature');
        const hasSecurity = this.changes.some(c => c.type === 'security');
        const hasBugfixes = this.changes.some(c => c.type === 'bugfix');
        let primaryType = 'improvement';
        if (hasFeatures)
            primaryType = 'feature';
        else if (hasSecurity)
            primaryType = 'security';
        else if (hasBugfixes)
            primaryType = 'bugfix';
        const impacts = this.changes.map(c => c.impact);
        let highestImpact = 'low';
        if (impacts.includes('high'))
            highestImpact = 'high';
        else if (impacts.includes('medium'))
            highestImpact = 'medium';
        // Collect all affected roles
        const allRoles = new Set();
        this.changes.forEach(c => c.affectedRoles.forEach(role => allRoles.add(role)));
        // Generate title and description
        const title = this.generateTitle();
        const description = this.generateDescription();
        const changelogData = {
            version,
            type: primaryType,
            title,
            description,
            impact: highestImpact,
            affectedRoles: Array.from(allRoles),
            isVisible: true,
            releaseDate: new Date().toISOString().split('T')[0],
            createdBy: userId,
        };
        const validatedData = insertChangeLogSchema.parse(changelogData);
        const [newChangeLog] = await db.insert(changeLogs).values(validatedData).returning();
        this.clearChanges();
        return newChangeLog;
    }
    generateTitle() {
        const features = this.changes.filter(c => c.type === 'feature').length;
        const improvements = this.changes.filter(c => c.type === 'improvement').length;
        const bugfixes = this.changes.filter(c => c.type === 'bugfix').length;
        const security = this.changes.filter(c => c.type === 'security').length;
        const parts = [];
        if (features > 0)
            parts.push(`${features} New Feature${features > 1 ? 's' : ''}`);
        if (improvements > 0)
            parts.push(`${improvements} Enhancement${improvements > 1 ? 's' : ''}`);
        if (bugfixes > 0)
            parts.push(`${bugfixes} Bug Fix${bugfixes > 1 ? 'es' : ''}`);
        if (security > 0)
            parts.push(`${security} Security Update${security > 1 ? 's' : ''}`);
        return parts.join(' & ') || 'System Update';
    }
    generateDescription() {
        const groupedChanges = {
            feature: this.changes.filter(c => c.type === 'feature'),
            improvement: this.changes.filter(c => c.type === 'improvement'),
            bugfix: this.changes.filter(c => c.type === 'bugfix'),
            security: this.changes.filter(c => c.type === 'security'),
        };
        const sections = [];
        if (groupedChanges.feature.length > 0) {
            sections.push(`New Features: ${groupedChanges.feature.map(c => c.title).join(', ')}.`);
        }
        if (groupedChanges.improvement.length > 0) {
            sections.push(`Improvements: ${groupedChanges.improvement.map(c => c.title).join(', ')}.`);
        }
        if (groupedChanges.bugfix.length > 0) {
            sections.push(`Bug Fixes: ${groupedChanges.bugfix.map(c => c.title).join(', ')}.`);
        }
        if (groupedChanges.security.length > 0) {
            sections.push(`Security Updates: ${groupedChanges.security.map(c => c.title).join(', ')}.`);
        }
        return sections.join(' ');
    }
}
// Export singleton instance
export const autoTracker = new AutoChangelogTracker();
// Helper functions to easily track common changes
export function trackMobileImprovement(description, impact = 'medium') {
    autoTracker.trackChange({
        type: 'improvement',
        title: 'Mobile Experience Enhancement',
        description: `Mobile UI improvements: ${description}`,
        impact,
        affectedRoles: ['admin', 'finance', 'requester']
    });
}
export function trackEmailFeature(description, impact = 'high') {
    autoTracker.trackChange({
        type: 'feature',
        title: 'Email System Enhancement',
        description: `Email functionality improvements: ${description}`,
        impact,
        affectedRoles: ['admin']
    });
}
export function trackUIImprovement(description, impact = 'low') {
    autoTracker.trackChange({
        type: 'improvement',
        title: 'User Interface Enhancement',
        description: `UI/UX improvements: ${description}`,
        impact,
        affectedRoles: ['admin', 'finance', 'requester']
    });
}
export function trackBugFix(description, impact = 'low') {
    autoTracker.trackChange({
        type: 'bugfix',
        title: 'Bug Fix',
        description: `Fixed issue: ${description}`,
        impact,
        affectedRoles: ['admin', 'finance', 'requester']
    });
}
export function trackSecurityUpdate(description, impact = 'high') {
    autoTracker.trackChange({
        type: 'security',
        title: 'Security Enhancement',
        description: `Security improvements: ${description}`,
        impact,
        affectedRoles: ['admin', 'finance', 'requester']
    });
}
