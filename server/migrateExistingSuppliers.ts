import { db } from "./db";
import { suppliers, supplierDepots } from "@shared/schema";
import { eq } from "drizzle-orm";

// Migration script to create initial depots for existing suppliers
export async function migrateExistingSuppliersToDepots() {
  console.log("Starting migration: Creating initial depots for existing suppliers...");
  
  try {
    // Get all suppliers
    const allSuppliers = await db.select().from(suppliers);
    console.log(`Found ${allSuppliers.length} suppliers to migrate`);
    
    for (const supplier of allSuppliers) {
      // Check if supplier already has depots
      const existingDepots = await db
        .select()
        .from(supplierDepots)
        .where(eq(supplierDepots.supplierId, supplier.id));
      
      if (existingDepots.length === 0) {
        // Create initial depot using supplier's contact details as "Depot 1" (Main)
        const initialDepotData = {
          supplierId: supplier.id,
          name: "Depot 1",
          address: supplier.address,
          email: supplier.email,
          phone: supplier.phone || "",
          contactPerson: supplier.contactPerson || "",
          isMain: true
        };
        
        await db.insert(supplierDepots).values(initialDepotData);
        console.log(`Created initial depot for supplier: ${supplier.name}`);
      } else {
        console.log(`Supplier ${supplier.name} already has ${existingDepots.length} depot(s) - skipping`);
      }
    }
    
    console.log("Migration completed successfully!");
  } catch (error) {
    console.error("Migration failed:", error);
    throw error;
  }
}

// Run migration if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  migrateExistingSuppliersToDepots()
    .then(() => {
      console.log("Migration script completed");
      process.exit(0);
    })
    .catch((error) => {
      console.error("Migration script failed:", error);
      process.exit(1);
    });
}