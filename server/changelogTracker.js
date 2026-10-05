import { db } from './db';
class ChangelogTracker {
    pendingChanges = [];
    // Add a change to track
    addChange(change) {
        this.pendingChanges.push(change);
        console.log(`[CHANGELOG] Tracked change: ${change.title}`);
    }
    // Get all pending changes
    getPendingChanges() {
        return [...this.pendingChanges];
    }
    // Clear pending changes
    clearPendingChanges() {
        this.pendingChanges = [];
    }
    // Commit all pending changes as a single changelog entry
    async commitChanges(version, userId, emailUsers = false) {
        if (this.pendingChanges.length === 0) {
            console.log('[CHANGELOG] No pending changes to commit');
            return;
        }
        const consolidatedEntry = this.consolidateChanges(version);
        try {
            const { changeLogs, insertChangeLogSchema } = await import('@shared/schema');
            const validatedData = insertChangeLogSchema.parse({
                version: consolidatedEntry.version,
                type: consolidatedEntry.type,
                title: consolidatedEntry.title,
                description: consolidatedEntry.description,
                howToUse: consolidatedEntry.howToUse,
                impact: consolidatedEntry.impact,
                affectedRoles: consolidatedEntry.affectedRoles,
                isVisible: true,
                releaseDate: new Date().toISOString().split('T')[0],
                createdBy: userId,
            });
            const [newChangeLog] = await db
                .insert(changeLogs)
                .values(validatedData)
                .returning();
            console.log(`[CHANGELOG] Committed changelog entry: ${consolidatedEntry.title}`);
            // Email users if requested
            if (emailUsers) {
                try {
                    // Import emailQueue here to avoid circular dependency
                    const { emailQueue } = require('./emailQueue');
                    await emailQueue.sendChangelogToUsers(newChangeLog.id);
                    console.log(`[CHANGELOG] Email notification sent for changelog: ${newChangeLog.id}`);
                }
                catch (emailError) {
                    console.error('[CHANGELOG] Failed to send email notification:', emailError);
                }
            }
            this.clearPendingChanges();
        }
        catch (error) {
            console.error('[CHANGELOG] Failed to commit changes:', error);
            throw error;
        }
    }
    // Consolidate multiple changes into a single entry
    consolidateChanges(version) {
        const features = this.pendingChanges.filter(c => c.type === 'feature');
        const improvements = this.pendingChanges.filter(c => c.type === 'improvement');
        const bugfixes = this.pendingChanges.filter(c => c.type === 'bugfix');
        const security = this.pendingChanges.filter(c => c.type === 'security');
        // Determine primary type
        let primaryType = 'improvement';
        if (features.length > 0)
            primaryType = 'feature';
        else if (security.length > 0)
            primaryType = 'security';
        else if (bugfixes.length > 0)
            primaryType = 'bugfix';
        // Determine impact (take highest)
        const impacts = this.pendingChanges.map(c => c.impact);
        let highestImpact = 'low';
        if (impacts.includes('high'))
            highestImpact = 'high';
        else if (impacts.includes('medium'))
            highestImpact = 'medium';
        // Collect all affected roles
        const allRoles = new Set();
        this.pendingChanges.forEach(c => c.affectedRoles.forEach(role => allRoles.add(role)));
        // Generate title and description
        const title = this.generateTitle(features, improvements, bugfixes, security);
        const description = this.generateDescription(features, improvements, bugfixes, security);
        const howToUse = this.generateHowToUse(this.pendingChanges);
        return {
            version,
            type: primaryType,
            title,
            description,
            howToUse,
            impact: highestImpact,
            affectedRoles: Array.from(allRoles),
            createdBy: '' // Will be set by caller
        };
    }
    generateTitle(features, improvements, bugfixes, security) {
        const parts = [];
        if (features.length > 0) {
            parts.push(`${features.length} New Feature${features.length > 1 ? 's' : ''}`);
        }
        if (improvements.length > 0) {
            parts.push(`${improvements.length} Enhancement${improvements.length > 1 ? 's' : ''}`);
        }
        if (bugfixes.length > 0) {
            parts.push(`${bugfixes.length} Bug Fix${bugfixes.length > 1 ? 'es' : ''}`);
        }
        if (security.length > 0) {
            parts.push(`${security.length} Security Update${security.length > 1 ? 's' : ''}`);
        }
        return parts.join(' & ');
    }
    generateDescription(features, improvements, bugfixes, security) {
        const sections = [];
        if (features.length > 0) {
            sections.push(`New Features: ${features.map(f => f.title).join(', ')}.`);
        }
        if (improvements.length > 0) {
            sections.push(`Improvements: ${improvements.map(i => i.title).join(', ')}.`);
        }
        if (bugfixes.length > 0) {
            sections.push(`Bug Fixes: ${bugfixes.map(b => b.title).join(', ')}.`);
        }
        if (security.length > 0) {
            sections.push(`Security Updates: ${security.map(s => s.title).join(', ')}.`);
        }
        return sections.join(' ');
    }
    generateHowToUse(changes) {
        const usageInstructions = changes
            .filter(c => c.howToUse)
            .map(c => c.howToUse)
            .join(' ');
        return usageInstructions || 'Updates are automatically applied to your system.';
    }
    // Helper methods for common changes
    addFeature(title, description, affectedRoles = ['admin', 'finance', 'requester'], impact = 'medium', howToUse, createdBy = 'system') {
        this.addChange({
            version: '', // Will be set when committing
            type: 'feature',
            title,
            description,
            howToUse,
            impact,
            affectedRoles,
            createdBy
        });
    }
    addImprovement(title, description, affectedRoles = ['admin', 'finance', 'requester'], impact = 'low', howToUse, createdBy = 'system') {
        this.addChange({
            version: '', // Will be set when committing
            type: 'improvement',
            title,
            description,
            howToUse,
            impact,
            affectedRoles,
            createdBy
        });
    }
    addBugfix(title, description, affectedRoles = ['admin', 'finance', 'requester'], impact = 'low', howToUse, createdBy = 'system') {
        this.addChange({
            version: '', // Will be set when committing
            type: 'bugfix',
            title,
            description,
            howToUse,
            impact,
            affectedRoles,
            createdBy
        });
    }
    addSecurity(title, description, affectedRoles = ['admin', 'finance', 'requester'], impact = 'high', howToUse, createdBy = 'system') {
        this.addChange({
            version: '', // Will be set when committing
            type: 'security',
            title,
            description,
            howToUse,
            impact,
            affectedRoles,
            createdBy
        });
    }
}
// Export singleton instance
export const changelogTracker = new ChangelogTracker();
// Helper function to auto-track common development changes
export function trackDevelopmentChange(type, description, impact = 'medium') {
    const userId = 'ad2a5616-aeec-4328-bb3e-6c37b09be356'; // Default admin user
    switch (type) {
        case 'mobile-improvement':
            changelogTracker.addImprovement('Mobile Experience Enhancement', `Mobile UI improvements: ${description}`, ['admin', 'finance', 'requester'], impact, 'Experience improved mobile navigation and responsive design across all devices.', userId);
            break;
        case 'email-enhancement':
            changelogTracker.addFeature('Email System Enhancement', `Email functionality improvements: ${description}`, ['admin'], impact, 'Admin users can now use enhanced email features for better communication and notification management.', userId);
            break;
        case 'ui-enhancement':
            changelogTracker.addImprovement('User Interface Enhancement', `UI/UX improvements: ${description}`, ['admin', 'finance', 'requester'], impact, 'Enjoy improved user interface and better user experience across the platform.', userId);
            break;
        case 'security-fix':
            changelogTracker.addSecurity('Security Enhancement', `Security improvements: ${description}`, ['admin', 'finance', 'requester'], impact, 'Security updates are automatically applied to enhance system protection.', userId);
            break;
        case 'performance-improvement':
            changelogTracker.addImprovement('Performance Enhancement', `Performance improvements: ${description}`, ['admin', 'finance', 'requester'], impact, 'Performance improvements are automatically applied for better system responsiveness.', userId);
            break;
    }
}
