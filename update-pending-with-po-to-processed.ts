
import { db } from './server/db';
import { requisitions, purchaseOrders } from './shared/schema';
import { eq, inArray } from 'drizzle-orm';

async function updatePendingWithPOToProcessed() {
  console.log('Starting update of "Pending PO" and "Approved" requisitions that already have a Purchase Order...\n');
  
  try {
    // Find all requisitions with status 'contracts_approved' (Pending PO)
    const pendingRequisitions = await db
      .select()
      .from(requisitions)
      .where(inArray(requisitions.status, ['contracts_approved', 'approved']));

    console.log(`Found ${pendingRequisitions.length} requisitions with "Pending PO"/"Approved" status\n`);
    
    if (pendingRequisitions.length === 0) {
      console.log('No requisitions to check.');
      return;
    }
    
    // For each pending requisition, check if it has a purchase order
    const requisitionsToUpdate = [];
    
    for (const req of pendingRequisitions) {
      const existingPO = await db
        .select()
        .from(purchaseOrders)
        .where(eq(purchaseOrders.requisitionId, req.id))
        .limit(1);
      
      if (existingPO.length > 0) {
        requisitionsToUpdate.push({
          requisition: req,
          po: existingPO[0]
        });
      }
    }
    
    console.log(`Found ${requisitionsToUpdate.length} requisitions with "Pending PO" status that already have a Purchase Order:\n`);
    
    if (requisitionsToUpdate.length === 0) {
      console.log('No requisitions need to be updated.');
      return;
    }
    
    // Display the requisitions that will be updated
    console.log('Requisitions to be updated:');
    requisitionsToUpdate.forEach(({ requisition, po }) => {
      console.log(`- ${requisition.requisitionNumber} (ID: ${requisition.id}) -> PO: ${po.poNumber}`);
    });
    
    // Update all these requisitions to processed
    const requisitionIds = requisitionsToUpdate.map(r => r.requisition.id);
    
    for (const id of requisitionIds) {
      await db
        .update(requisitions)
        .set({ 
          status: 'processed',
          updatedAt: new Date()
        })
        .where(eq(requisitions.id, id));
    }
    
    console.log(`\n✅ Successfully updated ${requisitionIds.length} requisitions to "Processed" status`);
    
    // Display updated requisitions
    console.log('\nUpdated requisitions:');
    requisitionsToUpdate.forEach(({ requisition, po }) => {
      console.log(`- ${requisition.requisitionNumber} (ID: ${requisition.id}) - Status: processed - PO: ${po.poNumber}`);
    });
    
  } catch (error) {
    console.error('❌ Error updating requisitions:', error);
    throw error;
  }
  
  console.log('\n--- Update Complete ---');
  process.exit(0);
}

updatePendingWithPOToProcessed();
