// Comprehensive Change Tracking System
// Automatically tracks all system changes to pending changes

import { db } from './db';
import { changeLogs } from '@shared/schema';
import { eq } from 'drizzle-orm';

export interface SystemChange {
  type: 'data' | 'configuration' | 'feature' | 'bugfix' | 'security';
  entity: string; // What was changed (e.g., 'supplier', 'requisition', 'user')
  action: string; // What action was taken (e.g., 'created', 'updated', 'deleted')
  details: string; // Human-readable description
  userId?: string; // Who made the change
  timestamp: Date;
  metadata?: Record<string, any>; // Additional data about the change
}

class ChangeTracker {
  private pendingChanges: SystemChange[] = [];
  private autoTrackingEnabled: boolean = true;

  // Track a system change
  trackChange(change: Omit<SystemChange, 'timestamp'>) {
    if (!this.autoTrackingEnabled) return;

    const fullChange: SystemChange = {
      ...change,
      timestamp: new Date()
    };

    this.pendingChanges.push(fullChange);
    console.log(`[CHANGE-TRACKER] Tracked: ${change.entity} - ${change.action}: ${change.details}`);
    
    // Automatically save to pending changes
    this.saveToPendingChanges(fullChange);
  }

  // Save change to pending changes in database
  private async saveToPendingChanges(change: SystemChange) {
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
      } else {
        // Create new pending entry
        const pendingEntry = {
          version: `pending-${Date.now()}`,
          type: 'improvement' as const,
          title: 'Pending System Changes',
          description: `• ${change.details}`,
          impact: 'medium' as const,
          affectedRoles: ['admin', 'finance'] as string[],
          isVisible: false,
          status: 'pending' as const,
          releaseDate: new Date().toISOString().split('T')[0],
          createdBy: change.userId || 'system'
        };

        await db.insert(changeLogs).values(pendingEntry);
      }
    } catch (error) {
      console.error('[CHANGE-TRACKER] Failed to save pending change:', error);
    }
  }

  // Track database operations
  trackDatabaseChange(
    entity: string,
    action: 'create' | 'update' | 'delete',
    details: string,
    userId?: string,
    metadata?: Record<string, any>
  ) {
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
  trackConfigurationChange(
    entity: string,
    details: string,
    userId?: string
  ) {
    this.trackChange({
      type: 'configuration',
      entity,
      action: 'configured',
      details,
      userId
    });
  }

  // Track feature additions
  trackFeatureChange(
    feature: string,
    details: string,
    userId?: string
  ) {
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
  getPendingChanges(): SystemChange[] {
    return [...this.pendingChanges];
  }

  // Enable/disable auto-tracking
  setAutoTracking(enabled: boolean) {
    this.autoTrackingEnabled = enabled;
  }
}

// Export singleton instance
export const changeTracker = new ChangeTracker();

// Helper functions for common tracking scenarios
export function trackSupplierChange(action: string, supplierName: string, details: string, userId?: string) {
  changeTracker.trackDatabaseChange('supplier', action as any, `Supplier "${supplierName}": ${details}`, userId);
}

export function trackRequisitionChange(action: string, requisitionNumber: string, details: string, userId?: string) {
  changeTracker.trackDatabaseChange('requisition', action as any, `Requisition ${requisitionNumber}: ${details}`, userId);
}

export function trackPurchaseOrderChange(action: string, poNumber: string, details: string, userId?: string) {
  changeTracker.trackDatabaseChange('purchase_order', action as any, `PO ${poNumber}: ${details}`, userId);
}

export function trackUserChange(action: string, userEmail: string, details: string, adminId?: string) {
  changeTracker.trackDatabaseChange('user', action as any, `User ${userEmail}: ${details}`, adminId);
}

export function trackProjectChange(action: string, projectName: string, details: string, userId?: string) {
  changeTracker.trackDatabaseChange('project', action as any, `Project "${projectName}": ${details}`, userId);
}

export function trackSystemFeature(feature: string, description: string, userId?: string) {
  changeTracker.trackFeatureChange(feature, description, userId);
}