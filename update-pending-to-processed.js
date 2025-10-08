
// Script to update all "Pending PO" (contracts_approved) requisitions to "processed"
import { db } from './server/db.js';
import { requisitions } from './shared/schema.js';
import { eq } from 'drizzle-orm';

async function updatePendingToProcessed() {
  console.log('Starting update of Pending PO requisitions to Processed...\n');
  
  try {
    // Find all requisitions with status 'contracts_approved' (Pending PO)
    const pendingRequisitions = await db
      .select()
      .from(requisitions)
      .where(eq(requisitions.status, 'contracts_approved'));
    
    console.log(`Found ${pendingRequisitions.length} requisitions with status "Pending PO" (contracts_approved)`);
    
    if (pendingRequisitions.length === 0) {
      console.log('No requisitions to update.');
      return;
    }
    
    // Display the requisitions that will be updated
    console.log('\nRequisitions to be updated:');
    pendingRequisitions.forEach(req => {
      console.log(`- ${req.requisitionNumber} (ID: ${req.id})`);
    });
    
    // Update all contracts_approved requisitions to processed
    const result = await db
      .update(requisitions)
      .set({ 
        status: 'processed',
        updatedAt: new Date()
      })
      .where(eq(requisitions.status, 'contracts_approved'))
      .returning();
    
    console.log(`\n✅ Successfully updated ${result.length} requisitions to "Processed" status`);
    
    // Display updated requisitions
    console.log('\nUpdated requisitions:');
    result.forEach(req => {
      console.log(`- ${req.requisitionNumber} (ID: ${req.id}) - Status: ${req.status}`);
    });
    
  } catch (error) {
    console.error('❌ Error updating requisitions:', error);
    throw error;
  }
  
  console.log('\n--- Update Complete ---');
  process.exit(0);
}

updatePendingToProcessed();
