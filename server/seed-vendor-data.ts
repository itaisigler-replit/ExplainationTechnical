import { VendorMatcher } from "./vendor-matcher";

/**
 * Seed vendor product data
 */
export async function seedVendorData() {
  console.log("Seeding vendor data...");

  const matcher = new VendorMatcher();
  await matcher.seedSampleVendorData();

  console.log("Vendor data seeded successfully!");
}

// Auto-run on import
seedVendorData()
  .then(() => {
    console.log("Vendor seeding completed!");
  })
  .catch((error) => {
    console.error("Vendor seeding failed:", error);
  });
