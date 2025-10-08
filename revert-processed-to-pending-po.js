

// Script to revert REQ-2025-0270 and REQ-2025-0271 from "processed" back to "contracts_approved" (Pending PO)
import { db } from './server/db.js';
import { requisitions } from './shared/schema.js';
import { eq, inArray } from 'drizzle-orm';

async function revertProcessedToPendingPO() {
  console.log('Starting revert of processed requisitions back to Pending PO status...\n');
  
  try {
    // The two requisition IDs we want to revert
    const requisitionIds = [279, 280]; // REQ-2025-0270 and REQ-2025-0271
    
    // Find these specific requisitions
    const targetRequisitions = await db
      .select()
      .from(requisitions)
      .where(inArray(requisitions.id, requisitionIds));
    
    console.log(`Found ${targetRequisitions.length} requisitions to revert:`);
    targetRequisitions.forEach(req => {
      console.log(`- ${req.requisitionNumber} (ID: ${req.id}) - Current status: ${req.status}`);
    });
    
    if (targetRequisitions.length === 0) {
      console.log('No requisitions found to revert.');
      return;
    }
    
    // Revert these requisitions back to contracts_approved (Pending PO)
    const result = await db
      .update(requisitions)
      .set({ 
        status: 'contracts_approved',
        updatedAt: new Date()
      })
      .where(inArray(requisitions.id, requisitionIds))
      .returning();
    
    console.log(`\n✅ Successfully reverted ${result.length} requisitions to "Pending PO" (contracts_approved) status`);
    
    // Display reverted requisitions
    console.log('\nReverted requisitions:');
    result.forEach(req => {
      console.log(`- ${req.requisitionNumber} (ID: ${req.id}) - New status: ${req.status}`);
    });
    
  } catch (error) {
    console.error('❌ Error reverting requisitions:', error);
    throw error;
  }
  
  console.log('\n--- Revert Complete ---');
  process.exit(0);
}

revertProcessedToPendingPO();
