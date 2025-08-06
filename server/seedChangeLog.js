// Seed the change log with initial entries
import { db } from './db.js';
import { changeLogs } from '../shared/schema.js';

const initialChangeLogs = [
  {
    version: "v2.5.1",
    type: "bugfix",
    title: "Critical React Component Export Fixes & Hook Optimization",
    description: "Fixed critical React component export issues causing application crashes in Header and Sidebar components. Resolved 'Cannot read properties of null (reading useContext)' errors and invalid hook call warnings. Updated component exports to use proper ES6 default exports and optimized React hook usage patterns.",
    howToUse: "No action required - all fixes are automatically applied. Users should experience improved application stability with no more component crashes during navigation. Page transitions and layout rendering are now more reliable.",
    impact: "high",
    affectedRoles: ["admin", "finance", "requester", "operations"],
    releaseDate: new Date('2025-08-06'),
    createdBy: "system",
    isVisible: true
  },
  {
    version: "v2.5.0",
    type: "feature",
    title: "Enhanced Purchase Order Management & Performance Optimization",
    description: "Implemented advanced purchase order editing capabilities with real-time validation. Added comprehensive email delivery tracking with visual status indicators. Enhanced depot management system with supplier-specific delivery addresses. Optimized database queries for better performance on large datasets.",
    howToUse: "Navigate to Purchase Orders page to access new editing features. Email status indicators appear automatically next to each order showing delivery confirmation. Use the new depot selection when creating requisitions for precise delivery addressing.",
    impact: "medium",
    affectedRoles: ["admin", "finance", "operations"],
    releaseDate: new Date('2025-08-05'),
    createdBy: "system",
    isVisible: true
  },
  {
    version: "v2.4.2",
    type: "improvement",
    title: "WebSocket Connection Stability & Error Logging Enhancement",
    description: "Improved WebSocket connection handling for real-time updates with automatic reconnection logic. Enhanced client-side error logging system for better debugging and user experience tracking. Added comprehensive console error monitoring and reporting.",
    howToUse: "Real-time updates now work more reliably across all pages. If connection is lost, the system will automatically attempt to reconnect. Error reporting helps our team identify and fix issues faster.",
    impact: "low",
    affectedRoles: ["admin", "finance", "requester", "operations"],
    releaseDate: new Date('2025-08-04'),
    createdBy: "system",
    isVisible: true
  },
  {
    version: "v2.4.1",
    type: "bugfix",
    title: "Dialog Component Accessibility & Form Validation Fixes",
    description: "Fixed accessibility warnings for dialog components missing proper ARIA descriptions. Resolved form validation issues in requisition creation process. Enhanced tab navigation flow for better user experience in multi-step forms.",
    howToUse: "Dialog boxes now have proper accessibility features for screen readers. Form validation provides clearer feedback during requisition creation. Tab navigation between form sections is more intuitive.",
    impact: "low",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: new Date('2025-08-03'),
    createdBy: "system",
    isVisible: true
  },
  {
    version: "v2.4.0",
    type: "security",
    title: "Enhanced Security & Email System Hardening",
    description: "Complete security overhaul implemented after email breach. All hardcoded credentials removed and replaced with environment variables. Added comprehensive encryption for database fields and API communications. Enhanced authentication system with JWT security.",
    howToUse: "No action required - all security improvements are automatically active. Email system now uses secure environment variables only. Admin users can monitor security logs in the admin panel.",
    impact: "high",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: new Date('2025-01-04'),
    createdBy: "system", // This will need to be updated with actual admin user ID
    isVisible: true
  },
  {
    version: "v2.3.0",
    type: "feature",
    title: "Purchase Order Delete Authorization & Audit Trail",
    description: "Purchase order deletion is now restricted to admin users only for enhanced security. Added comprehensive audit trail tracking for all purchase order actions including deletions, with mandatory deletion reasons and smart confirmation dialogs.",
    howToUse: "Only admin users can delete purchase orders. When deleting, you'll see a confirmation dialog asking for a deletion reason. All deletions are logged in the audit trail for accountability.",
    impact: "medium",
    affectedRoles: ["admin", "finance"],
    releaseDate: new Date('2025-01-03'),
    createdBy: "system",
    isVisible: true
  },
  {
    version: "v2.2.0",
    type: "feature",
    title: "Real-time Email Notifications & Queue System",
    description: "Implemented comprehensive email notification system with real-time status updates, retry mechanisms, and background processing. Email logs are now tracked with delivery status and automatic notifications for users.",
    howToUse: "Email notifications are sent automatically for requisitions and purchase orders. Check the 'Email Logs' section in admin panel to monitor email delivery status. Failed emails are automatically retried up to 3 times.",
    impact: "medium",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: new Date('2025-01-02'),
    createdBy: "system",
    isVisible: true
  },
  {
    version: "v2.1.0",
    type: "improvement",
    title: "Enhanced Performance Tracking & Dashboard",
    description: "Added visual performance indicators for order processing times. Dashboard now shows delivery performance metrics with color-coded badges (Fast: <3 days, Good: 3-7 days, Slow: >7 days). Improved caching for faster load times.",
    howToUse: "Performance badges appear automatically on requisitions and purchase orders. Green badges indicate fast processing (under 3 days), yellow for good performance (3-7 days), and red for slow processing (over 7 days). View overall performance stats on the dashboard.",
    impact: "low",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: new Date('2025-01-01'),
    createdBy: "system",
    isVisible: true
  },
  {
    version: "v2.0.0",
    type: "feature",
    title: "Site Contact Integration & What3Words Support",
    description: "Added comprehensive site contact management for each project with name and phone number fields. Site contact information now automatically populates delivery information and appears on purchase order PDFs. Enhanced project delivery addresses with What3Words integration for precise location tracking.",
    howToUse: "When creating projects, add site contact name and phone number in the project form. This information will automatically appear on purchase orders and delivery addresses. Use What3Words coordinates (e.g., ///sadly.straw.sands) for precise delivery locations.",
    impact: "high",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: new Date('2024-12-30'),
    createdBy: "system",
    isVisible: true
  }
];

async function seedChangeLogs() {
  try {
    console.log('Seeding change logs...');
    
    // Insert all change logs
    const result = await db.insert(changeLogs).values(initialChangeLogs).returning();
    
    console.log(`Successfully seeded ${result.length} change log entries`);
    return result;
  } catch (error) {
    console.error('Error seeding change logs:', error);
    throw error;
  }
}

// Run the seed if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  seedChangeLogs()
    .then(() => {
      console.log('Change log seeding completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Change log seeding failed:', error);
      process.exit(1);
    });
}

export { seedChangeLogs };