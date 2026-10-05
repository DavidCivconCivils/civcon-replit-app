// Comprehensive Change Tracking System
// Automatically tracks all system changes to pending changes
import { db } from './db';
import { changeLogs } from '@shared/schema';
import { eq } from 'drizzle-orm';
class ChangeTracker {
    pendingChanges = [];
    autoTrackingEnabled = true;
    // Track a system change
    trackChange(change) {
        if (!this.autoTrackingEnabled)
            return;
        const fullChange = {
            ...change,
            timestamp: new Date()
        };
        this.pendingChanges.push(fullChange);
        console.log(`[CHANGE-TRACKER] Tracked: ${change.entity} - ${change.action}: ${change.details}`);
        // Automatically save to pending changes
        this.saveToPendingChanges(fullChange);
    }
    // Save change to pending changes in database
    async saveToPendingChanges(change) {
        try {
            // Check if there's already a pending changelog entry
            const existingPending = await db
                .select()
                .from(changeLogs)
                .where(eq(changeLogs.status, 'pending'))
                .limit(1);
            if (existingPending.length > 0) {
                // Update existing pending entry
                const current = existingPending[0];
                const currentDetails = current.description || '';
                const newDetail = `• ${change.details}`;
                // Append new change to description
                const updatedDescription = currentDetails
                    ? `${currentDetails}\n${newDetail}`
                    : newDetail;
                await db
                    .update(changeLogs)
                    .set({
                    description: updatedDescription,
                    updatedAt: new Date()
                })
                    .where(eq(changeLogs.id, current.id));
            }
            else {
                // Create new pending entry
                const pendingEntry = {
                    version: `pending-${Date.now()}`,
                    type: 'improvement',
                    title: 'Pending System Changes',
                    description: `• ${change.details}`,
                    impact: 'medium',
                    affectedRoles: ['admin', 'finance'],
                    isVisible: false,
                    status: 'pending',
                    releaseDate: new Date().toISOString().split('T')[0],
                    createdBy: change.userId || 'system'
                };
                await db.insert(changeLogs).values(pendingEntry);
            }
        }
        catch (error) {
            console.error('[CHANGE-TRACKER] Failed to save pending change:', error);
        }
    }
    // Track database operations
    trackDatabaseChange(entity, action, details, userId, metadata) {
        this.trackChange({
            type: 'data',
            entity,
            action,
            details,
            userId,
            metadata
        });
    }
    // Track configuration changes
    trackConfigurationChange(entity, details, userId) {
        this.trackChange({
            type: 'configuration',
            entity,
            action: 'configured',
            details,
            userId
        });
    }
    // Track feature additions
    trackFeatureChange(feature, details, userId) {
        this.trackChange({
            type: 'feature',
            entity: feature,
            action: 'added',
            details,
            userId
        });
    }
    // Clear pending changes (after they're committed)
    clearPendingChanges() {
        this.pendingChanges = [];
    }
    // Get all pending changes
    getPendingChanges() {
        return [...this.pendingChanges];
    }
    // Enable/disable auto-tracking
    setAutoTracking(enabled) {
        this.autoTrackingEnabled = enabled;
    }
}
// Export singleton instance
export const changeTracker = new ChangeTracker();
// Helper functions for common tracking scenarios
export function trackSupplierChange(action, supplierName, details, userId) {
    changeTracker.trackDatabaseChange('supplier', action, `Supplier "${supplierName}": ${details}`, userId);
}
export function trackRequisitionChange(action, requisitionNumber, details, userId) {
    changeTracker.trackDatabaseChange('requisition', action, `Requisition ${requisitionNumber}: ${details}`, userId);
}
export function trackPurchaseOrderChange(action, poNumber, details, userId) {
    changeTracker.trackDatabaseChange('purchase_order', action, `PO ${poNumber}: ${details}`, userId);
}
export function trackUserChange(action, userEmail, details, adminId) {
    changeTracker.trackDatabaseChange('user', action, `User ${userEmail}: ${details}`, adminId);
}
export function trackProjectChange(action, projectName, details, userId) {
    changeTracker.trackDatabaseChange('project', action, `Project "${projectName}": ${details}`, userId);
}
export function trackSystemFeature(feature, description, userId) {
    changeTracker.trackFeatureChange(feature, description, userId);
}
