import { db } from './db';
import { requisitions, supplierDepots } from '@shared/schema';
import { eq, isNull, and } from 'drizzle-orm';
/**
 * Migration script to ensure all existing requisitions and purchase orders
 * have proper depot assignments. This will assign the main depot for each
 * supplier to requisitions that don't have a depot assigned.
 */
export async function migrateDepotAssignments() {
    console.log('Starting depot assignment migration...');
    try {
        // Step 1: Find all requisitions without depot assignments
        const requisitionsWithoutDepot = await db
            .select({
            id: requisitions.id,
            requisitionNumber: requisitions.requisitionNumber,
            supplierId: requisitions.supplierId,
        })
            .from(requisitions)
            .where(isNull(requisitions.supplierDepotId));
        console.log(`Found ${requisitionsWithoutDepot.length} requisitions without depot assignments`);
        // Step 2: Update each requisition with the supplier's main depot
        let updatedRequisitions = 0;
        for (const requisition of requisitionsWithoutDepot) {
            // Find the main depot for this supplier
            const mainDepot = await db
                .select({
                id: supplierDepots.id,
                name: supplierDepots.name,
            })
                .from(supplierDepots)
                .where(and(eq(supplierDepots.supplierId, requisition.supplierId), eq(supplierDepots.isMain, true)))
                .limit(1);
            if (mainDepot.length > 0) {
                // Update the requisition with the main depot
                await db
                    .update(requisitions)
                    .set({
                    supplierDepotId: mainDepot[0].id,
                    updatedAt: new Date(),
                })
                    .where(eq(requisitions.id, requisition.id));
                console.log(`Updated requisition ${requisition.requisitionNumber} with depot: ${mainDepot[0].name}`);
                updatedRequisitions++;
            }
            else {
                console.warn(`No main depot found for supplier ID ${requisition.supplierId} (requisition ${requisition.requisitionNumber})`);
            }
        }
        // Step 3: Verify all requisitions now have depot assignments
        const remainingWithoutDepot = await db
            .select({
            id: requisitions.id,
            requisitionNumber: requisitions.requisitionNumber,
        })
            .from(requisitions)
            .where(isNull(requisitions.supplierDepotId));
        console.log(`Migration completed:`);
        console.log(`- Updated ${updatedRequisitions} requisitions`);
        console.log(`- ${remainingWithoutDepot.length} requisitions still without depot assignments`);
        if (remainingWithoutDepot.length > 0) {
            console.warn('Requisitions still without depot assignments:');
            remainingWithoutDepot.forEach(req => {
                console.warn(`  - ${req.requisitionNumber} (ID: ${req.id})`);
            });
        }
        return {
            success: true,
            updatedRequisitions,
            remainingWithoutDepot: remainingWithoutDepot.length,
        };
    }
    catch (error) {
        console.error('Error during depot assignment migration:', error);
        return {
            success: false,
            error: error.message,
        };
    }
}
// Run the migration if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
    migrateDepotAssignments()
        .then((result) => {
        console.log('Migration result:', result);
        process.exit(result.success ? 0 : 1);
    })
        .catch((error) => {
        console.error('Migration failed:', error);
        process.exit(1);
    });
}
