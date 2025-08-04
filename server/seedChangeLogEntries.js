import { db } from './db.js';
import { changeLogs } from '../shared/schema.js';

const historicalChangeLogs = [
  {
    version: "v1.0.0",
    type: "feature",
    title: "Initial System Launch",
    description: "Complete procurement management system launched with core functionality for managing projects, suppliers, requisitions, and purchase orders. Built with modern React frontend and Node.js backend with PostgreSQL database.",
    howToUse: "Access the system through the login page. Navigate using the sidebar menu to manage projects, suppliers, and create requisitions. Finance users can approve requisitions and generate purchase orders.",
    impact: "high",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: "2024-06-15",
    isVisible: true,
  },
  {
    version: "v1.1.0",
    type: "feature",
    title: "User Management & Role-Based Access",
    description: "Added comprehensive user management system with three user roles: Admin (full access), Finance (approval workflows), and Requester (create requisitions). Each role has specific permissions and access levels.",
    howToUse: "Admin users can manage users through the Users page in the sidebar. Different features are available based on your role - requesters create requisitions, finance users approve them, and admins have full access.",
    impact: "high",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: "2024-07-20",
    isVisible: true,
  },
  {
    version: "v1.2.0",
    type: "feature",
    title: "Depot Management System",
    description: "Introduced supplier depot management allowing multiple delivery locations per supplier. Automatic depot creation for new suppliers with cascading information updates throughout the system.",
    howToUse: "When adding suppliers, their main depot is automatically created. View and manage depots through the supplier details page. Depots appear in delivery address options when creating requisitions.",
    impact: "medium",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: "2024-08-10",
    isVisible: true,
  },
  {
    version: "v1.3.0",
    type: "feature",
    title: "Email Notification System",
    description: "Implemented comprehensive email notification system for requisition approvals, purchase order generation, and status updates. Background email queue with retry mechanism ensures reliable delivery.",
    howToUse: "Email notifications are sent automatically for key actions like requisition submissions and approvals. Check your email for important updates. Admin users can track email delivery in the Email Tracking section.",
    impact: "high",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: "2024-09-05",
    isVisible: true,
  },
  {
    version: "v1.4.0",
    type: "feature",
    title: "PDF Generation & Document Management",
    description: "Added server-side PDF generation for requisitions and purchase orders. Professional document templates with company branding, supplier information, and itemized details.",
    howToUse: "Use the 'Download PDF' button on requisitions and purchase orders to generate professional documents. PDFs include all relevant details and can be shared with suppliers and stakeholders.",
    impact: "medium",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: "2024-10-12",
    isVisible: true,
  },
  {
    version: "v1.5.0",
    type: "feature",
    title: "Project Management & Site Contacts",
    description: "Enhanced project management with site contact integration. Each project now includes site contact name and phone number that automatically populate delivery information and appear on purchase order PDFs.",
    howToUse: "Add site contact details when creating projects. This information will automatically appear in delivery addresses and on generated purchase order PDFs, ensuring suppliers know who to contact on-site.",
    impact: "medium",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: "2024-11-18",
    isVisible: true,
  },
  {
    version: "v1.6.0",
    type: "feature",
    title: "What3Words Integration",
    description: "Integrated What3Words location system for precise delivery addressing. Project locations now include What3Words references for accurate site identification and delivery coordination.",
    howToUse: "When creating projects, add What3Words coordinates (format: ///word.word.word) to the project address. This will appear on purchase orders and help suppliers find exact delivery locations.",
    impact: "low",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: "2024-12-03",
    isVisible: true,
  },
  {
    version: "v2.0.0",
    type: "feature",
    title: "Performance Tracking & Dashboard Analytics",
    description: "Major update introducing performance tracking for order timing with visual indicators and comprehensive dashboard statistics. Track days between requisition creation and delivery with performance badges.",
    howToUse: "View performance metrics on the dashboard showing delivery times and efficiency. Performance badges appear on orders indicating fast, normal, or slow delivery times. Use these insights to optimize supplier relationships.",
    impact: "high",
    affectedRoles: ["admin", "finance"],
    releaseDate: "2025-01-15",
    isVisible: true,
  },
  {
    version: "v2.1.0",
    type: "feature",
    title: "Real-time Updates & WebSocket Integration",
    description: "Implemented real-time updates throughout the system using WebSocket connections. All data changes, notifications, and status updates now appear instantly across all user sessions without page refreshes.",
    howToUse: "No action required - all updates now appear in real-time. When colleagues make changes, approve requisitions, or update orders, you'll see the changes immediately in your interface.",
    impact: "medium",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: "2025-02-08",
    isVisible: true,
  },
  {
    version: "v2.2.0",
    type: "feature",
    title: "Enhanced Error Logging & Monitoring",
    description: "Comprehensive error logging system implemented for HTTP, database, and client-side errors. Admin users can now monitor system health and troubleshoot issues through dedicated error log interface.",
    howToUse: "Admin users can view error logs through the Users page. Monitor system health, identify issues, and clear resolved errors. Error logs help maintain system reliability and user experience.",
    impact: "low",
    affectedRoles: ["admin"],
    releaseDate: "2025-02-28",
    isVisible: true,
  },
  {
    version: "v2.3.0",
    type: "security",
    title: "Purchase Order Security & Audit Controls",
    description: "Enhanced security for purchase order management. Deletion capability restricted to admin users only with smart delete confirmation system and comprehensive audit trail tracking for all purchase order actions.",
    howToUse: "Only admin users can delete purchase orders, with mandatory deletion reasons and confirmation. All purchase order actions are logged in audit trails visible to admin users for compliance and security monitoring.",
    impact: "medium",
    affectedRoles: ["admin", "finance"],
    releaseDate: "2025-03-15",
    isVisible: true,
  },
  {
    version: "v2.4.0",
    type: "security",
    title: "Enhanced Security & Email System Hardening",
    description: "Complete security overhaul implemented after email breach. All hardcoded credentials removed and replaced with environment variables. Added comprehensive encryption for database fields and API communications. Enhanced authentication system with JWT security.",
    howToUse: "No action required - all security improvements are automatically active. Email system now uses secure environment variables only. Admin users can monitor security logs in the admin panel.",
    impact: "high",
    affectedRoles: ["admin", "finance", "requester"],
    releaseDate: "2025-04-02",
    isVisible: true,
  }
];

async function seedChangeLogEntries() {
  try {
    console.log('Starting change log seeding...');
    
    // Get admin user (assuming first admin user for createdBy)
    const { users } = await import('../shared/schema.js');
    const { eq } = await import('drizzle-orm');
    
    const adminUsers = await db.select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'admin'))
      .limit(1);
    
    if (adminUsers.length === 0) {
      console.log('No admin user found, skipping change log seeding');
      return;
    }
    
    const adminUserId = adminUsers[0].id;
    console.log('Using admin user ID:', adminUserId);
    
    // Add createdBy to each entry
    const changeLogEntries = historicalChangeLogs.map(entry => ({
      ...entry,
      createdBy: adminUserId,
    }));
    
    // Insert entries
    for (const entry of changeLogEntries) {
      await db
        .insert(changeLogs)
        .values(entry)
        .onConflictDoNothing(); // Skip if version already exists
      
      console.log(`✓ Added change log entry: ${entry.version} - ${entry.title}`);
    }
    
    console.log(`✅ Successfully seeded ${changeLogEntries.length} change log entries`);
    
  } catch (error) {
    console.error('Error seeding change log entries:', error);
    throw error;
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  seedChangeLogEntries()
    .then(() => {
      console.log('Change log seeding completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Change log seeding failed:', error);
      process.exit(1);
    });
}

export { seedChangeLogEntries, historicalChangeLogs };