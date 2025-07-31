# Civcon Office - Procurement Management System

## Overview

This is a full-stack procurement management application built for construction companies to manage projects, suppliers, requisitions, and purchase orders. The system features a React frontend with TypeScript, Express.js backend, PostgreSQL database with Drizzle ORM, and comprehensive authentication and authorization mechanisms.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite for fast development and optimized builds
- **UI Library**: shadcn/ui components built on Radix UI primitives
- **Styling**: Tailwind CSS with custom design system
- **State Management**: TanStack Query (React Query) for server state
- **Routing**: Wouter for lightweight client-side routing
- **Forms**: React Hook Form with Zod validation

### Backend Architecture
- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js for REST API
- **Database**: PostgreSQL with Drizzle ORM
- **Authentication**: Passport.js with local strategy and session management
- **File Processing**: PDF generation with jsPDF
- **Email Service**: Nodemailer with Office 365 SMTP support

### Database Design
- **ORM**: Drizzle with PostgreSQL dialect
- **Schema Management**: Type-safe schema definitions with automatic migrations
- **Session Storage**: Database-backed sessions for authentication persistence
- **Relationships**: Foreign key constraints for data integrity

## Key Components

### Authentication System
- **Session-based authentication** using Passport.js Local Strategy
- **Password hashing** with Node.js crypto scrypt function
- **Role-based access control** (admin, finance, requester roles)
- **Secure session management** with database storage
- **CSRF protection** through cookie settings

### User Management
- **Multi-role system**: Admin, Finance, and Requester roles
- **User registration and management** by administrators
- **Profile management** with optional profile images
- **Email-based user identification**

### Project Management
- **Project tracking** with contract numbers and dates
- **Status management** (active, completed, on-hold)
- **Budget tracking** and expenditure monitoring
- **Project-specific requisition filtering**

### Supplier Management
- **Supplier database** with contact information
- **Supplier item catalogs** with pricing
- **Supplier performance tracking**
- **Integration with requisition system**

### Requisition System
- **Multi-item requisitions** with detailed specifications
- **Approval workflow** with status tracking
- **PDF generation** for requisition documents
- **Email notifications** to relevant parties
- **Edit and cancellation capabilities**

### Purchase Order Management
- **Purchase order creation** from approved requisitions
- **PDF generation** for official documents
- **Order tracking** and status management
- **Integration with supplier and project data**

## Data Flow

1. **User Authentication**: Users log in through the authentication system
2. **Role-based Access**: Different interfaces based on user roles
3. **Requisition Creation**: Requesters create requisitions for projects
4. **Approval Process**: Finance/Admin users review and approve requisitions
5. **Purchase Order Generation**: Approved requisitions become purchase orders
6. **Document Management**: PDFs generated and emailed to stakeholders
7. **Reporting**: Various reports generated from transaction data

## External Dependencies

### Production Dependencies
- **Database**: Neon PostgreSQL serverless database
- **Email Service**: Office 365 SMTP for email notifications
- **Authentication**: Session-based with database storage
- **PDF Generation**: Client-side PDF creation with jsPDF

### Development Tools
- **TypeScript**: Full type safety across frontend and backend
- **ESLint/Prettier**: Code quality and formatting
- **Vite**: Fast development server and build tool
- **Drizzle Kit**: Database schema management and migrations

## Deployment Strategy

### Development Environment
- **Local Development**: npm run dev starts both frontend and backend
- **Hot Reload**: Vite provides instant feedback for frontend changes
- **Database**: PostgreSQL connection via environment variables
- **Port Configuration**: Application runs on port 5000

### Production Build
- **Frontend Build**: Vite builds optimized static assets
- **Backend Bundle**: ESBuild creates production Node.js bundle
- **Asset Serving**: Express serves static files in production
- **Environment Variables**: Database URL and session secrets required

### Replit Configuration
- **Modules**: Node.js 20, Web, and PostgreSQL 16
- **Auto-scaling**: Configured for autoscale deployment
- **Build Process**: npm run build for production assets
- **Start Command**: npm run start for production server

## Real-Time Updates

### WebSocket Implementation
- **Server-side WebSocket support** with real-time broadcasting for all data changes
- **Client-side WebSocket hooks** for automatic cache invalidation and live updates
- **Auto-refresh functionality** with configurable intervals for different data types
- **Real-time email tracking** with instant status updates for queue, sent, and failed emails
- **Live notification updates** without page refreshes across all components

### Broadcasting Events
- Email queue operations (queued, sent, failed)
- Notification creation and updates
- Requisition and purchase order status changes
- General data updates for comprehensive real-time synchronization

## Changelog

```
Changelog:
- July 31, 2025. Implemented comprehensive responsive design enhancements with mobile-first approach
  - Enhanced StatsCard component with responsive design, iOS-inspired styling with gradients and hover effects
  - Created comprehensive responsive-table component with mobile card views and touch-optimized action buttons
  - Updated requisitions page with responsive table that maintains action button visibility during screen resizing
  - Updated purchase orders page with responsive design and mobile-friendly table layouts with mobile card alternatives
  - Updated subcontractors page with responsive table design and mobile card view alternatives
  - Added enhanced CSS utilities for responsive behavior including hover effects and proper action button visibility
  - Implemented mobile-first design with proper touch targets, responsive typography, and truncation throughout all major list pages
  - Added action-column-fixed class to ensure action buttons remain visible with sticky positioning
  - Created mobile card views that provide better touch experience on small screens
  - Enhanced status cards with responsive padding, typography, and interactive hover effects
  - All table interfaces now maintain essential information visibility across all screen sizes
- July 31, 2025. Enhanced email security by removing hardcoded credentials
  - Removed hardcoded email password from emailQueue.ts and made EMAIL_PASS environment variable required
  - All email templates now correctly use PROCUREMENT_EMAIL environment variable for contact information
  - Verified email templates display procurement email address properly in "For any questions please contact us at" text
  - Enhanced security posture by removing all hardcoded credentials from codebase
- July 31, 2025. Fixed duplicate purchase order emails and enhanced security
  - Fixed duplicate purchase order emails by removing automatic email sending during requisition approval
  - Purchase order emails now only sent when explicitly requested via Email button (no automatic sending)
  - Approval notification still sent to requester, but supplier email is now user-controlled
  - Replaced all hardcoded 'procurement@civconcivils.co.uk' references with PROCUREMENT_EMAIL environment variable
  - Prevents email backdooring and improves security posture
  - All email templates and routing now use configurable environment variable
  - Maintains fallback to original email for backward compatibility
- July 31, 2025. Fixed critical requisition form Continue button functionality and validation
  - Resolved missing goToNextTab function preventing tab navigation
  - Fixed both frontend and backend validation to allow £0.00 unit prices for free items
  - Enhanced validation logic with specific error messages for each item
  - Added comprehensive debugging and bulletproof validation checks
  - Continue button now works reliably with clear error messages for validation failures
  - Manual validation checks each field individually before form trigger validation
  - Users now get specific feedback on which item and field has validation issues
  - Backend schema updated to accept unit prices >= 0 instead of requiring positive values
- July 29, 2025. Implemented comprehensive error logging system for all HTTP status codes and database errors
  - Created centralized ErrorLogger class capturing all HTTP errors (401, 400, 500, etc.) with full context
  - Added automatic database error logging in storage layer with user tracking and operation details
  - Built comprehensive client-side error logger capturing JavaScript errors, console errors, and unhandled promise rejections
  - Created ErrorLogsManager component with real-time monitoring, filtering, and detailed error views
  - Integrated error logs as new tab in Users page accessible only to admin users
  - Added global error middleware and response interceptor for automatic HTTP error logging
  - System now monitors all errors from all users across the entire application with full context
  - Error logs include user identification, timestamps, stack traces, request details, and browser information
  - Added API endpoints for viewing, filtering, and deleting error logs with proper admin authorization
  - Comprehensive error tracking covers frontend JavaScript errors, backend API errors, and database failures
- July 29, 2025. Implemented comprehensive order performance tracking system
  - Created performance calculation system tracking days between requisition creation and delivery date
  - Added performance badges with red (last minute: ≤1 day) and green (on time: 2+ days) indicators
  - Built dashboard performance statistics widget showing personal and team metrics
  - Added performance columns to both requisitions and purchase orders tables
  - Fixed purchase order email sending error by correcting variable declaration order
  - Performance tracking currently uses "requisition raised" date (not purchase order issue date)
  - System automatically calculates and displays performance indicators across all order views
- July 24, 2025. Fixed depot information display and comprehensive PDF/email integration
  - Fixed getRequisition storage function to include depot information in API responses
  - Updated all purchase order storage functions to include depot information
  - Updated PDF generation to show only depot name and email (removed contact person and phone)
  - Enhanced all purchase order PDF generation calls to include depot data
  - Fixed existing purchase orders to display correct depot information instead of main supplier
  - Confirmed email routing correctly uses depot email addresses when depot is selected
  - Depot-based workflow now fully functional with proper information display in frontend and PDFs
  - Verified requisition creation stores correct user-selected depot IDs
- July 23, 2025. Enhanced depot-based email routing and added individual email queue deletion
  - Updated all purchase order emails to route to selected depot email instead of main supplier email
  - Enhanced email templates to include depot information when a depot is selected
  - All requisition approval, purchase order, and bulk email functionality now uses depot emails
  - Fixed email optimization to prevent successfully sent emails from being queued
  - All email routes now use sendEmailImmediately for instant delivery without queue buildup
  - Updated company branding to "Civcon Civil Engineering Ltd" across all email templates
  - Enhanced bulk email results to track depot vs supplier email routing
  - Added individual email deletion functionality with delete buttons for each queue item
  - Implemented DELETE endpoint for removing specific emails from queue
  - Added real-time cache invalidation for immediate UI updates after email deletion
  - Implemented automatic cleanup of sent emails from queue after successful delivery
  - Added manual cleanup API endpoint for removing sent emails from queue
  - Enhanced queue processing to automatically remove emails once successfully sent
  - Created depot assignment migration to ensure all existing requisitions have proper depot connections
  - Successfully migrated 63 existing requisitions to use their suppliers' main depots
  - Added admin migration API endpoint for running depot assignment updates
- July 22, 2025. Implemented comprehensive API performance optimizations and supplier information cascading
  - Enhanced query caching with 2-5 minute stale times for better response times
  - Added optimized batch fetching in purchase orders API to reduce N+1 queries
  - Implemented debounced search hooks to prevent excessive filtering operations
  - Created virtualization utilities and optimistic mutation hooks for instant UI feedback
  - Reduced auto-refresh intervals from 5-15 seconds to 30-60 seconds for better performance
  - Added database query limits (50-100 items) to improve response times
  - Enhanced client-side caching with proper garbage collection
  - Fixed bulk email formatting errors with proper formatDate function and imports
  - Implemented automatic supplier information cascading to requisitions and purchase orders
  - Enhanced supplier updates to automatically sync main depot contact information
  - Created informational component explaining cascade behavior to users
  - All supplier information changes now propagate automatically across the entire system
- July 21, 2025. Implemented comprehensive global error logging system
  - Created error_logs database table with user tracking, error details, timestamps, and stack traces  
  - Built backend API routes for creating, viewing, and clearing error logs with admin-only access control
  - Developed ErrorLogsManager component with real-time monitoring, detailed error views, and clear functionality
  - Added client-side error logger that captures JavaScript errors, console errors, and unhandled promise rejections
  - Integrated error logs as new tab in Users page accessible only to admin users
  - Set up automatic error logger initialization in application startup for comprehensive error tracking
  - Fixed fetch API call bug to ensure proper error logging without infinite loops
  - System now monitors all errors from all users across the entire application with full context and user identification
- July 21, 2025. Enhanced automatic depot creation system and fixed authorization issues
  - Modified supplier creation to automatically generate main depot using original contact details
  - Updated supplier editing to automatically create or update main depot when contact details change
  - Created migration script that processed 19 existing suppliers and generated their initial depots
  - Enhanced depot manager interface with custom naming capability (e.g., "[Supplier Name] - Main")
  - Fixed API request format issues preventing depot data from loading in frontend
  - Added proper error handling for supplier deletion when linked to requisitions
  - Fixed 401 authorization errors for finance users creating purchase orders by correcting user ID access
  - Enhanced purchase order creation to allow both finance and admin users
  - Verified requisition creation is open to all authenticated users (no role restrictions)
  - Ensured every supplier has at least one depot with their primary contact information
  - System maintains unlimited depot capability while ensuring consistent baseline functionality
- July 21, 2025. Fixed PDF generation issues and improved mobile responsiveness
  - Updated PDF export to use civcon-logo.svg instead of hardcoded "CIVCON CIVIL ENGINEERING" text
  - Fixed supplier information formatting with better text wrapping and auto-scaling to fit within boxes
  - Fixed "requested by" field to show user names instead of user IDs in PDF exports
  - Enhanced PDF generation with improved spacing and layout for supplier address and contact information
  - Added TypeScript fixes for PDF generation function parameters
  - Improved table responsiveness with min-width columns to prevent horizontal scrolling on mobile
  - Fixed missing Plus icon import in orders.tsx preventing orders page from loading
  - Enhanced button sizing and flex-shrink properties to prevent UI elements from disappearing
- July 18, 2025. Implemented comprehensive mobile responsive design across entire application
  - Added mobile hamburger menu with overlay navigation and touch-friendly sidebar
  - Implemented responsive grid layouts that stack properly on mobile devices
  - Enhanced table responsiveness with min-width columns and hidden less important columns on mobile
  - Added mobile-optimized typography with proper text sizing across all screen sizes
  - Implemented responsive spacing and padding throughout all components
  - Added mobile-friendly button sizing and full-width buttons where appropriate
  - Enhanced filter controls with stacked layouts on mobile devices
  - Improved touch targets and interaction areas for mobile users
  - Fixed horizontal scrolling issues in tables with proper column management
  - Added responsive tab navigation with condensed text on mobile
  - Enhanced mobile performance with optimized component rendering
- July 17, 2025. Enhanced purchase orders table with comprehensive filtering and improved data visibility
  - Added supplier column to show which supplier each purchase order is for
  - Added project contract number column for better project tracking
  - Implemented comprehensive filter functionality with status and supplier filters
  - Enhanced search to work across PO number, requisition ID, supplier name, project contract number, and project name
  - Added filter controls with dropdowns for status and supplier selection
  - Included filter indicators showing active filters and result counts
  - Updated backend API to include supplier and project information in purchase orders list
  - Improved table layout with proper formatting for contract numbers using monospace font
- July 15, 2025. Fixed multiple system issues and improved user experience
  - Fixed dashboard navigation arrow to redirect to requisitions page instead of 404 error
  - Enhanced PDF generation with improved text wrapping and auto-scaling for supplier information
  - Fixed bulk email validation errors by improving order ID array processing
  - Removed requisition status report from reports tab as requested
  - Enhanced project expenditure graphs with auto-expanding Y-axis based on data values
  - Improved error handling and debugging logs for bulk email functionality
  - Fixed purchase order creation form validation and error handling
  - Updated reports page layout to accommodate removal of requisition status chart
  - Added "Process & Email" button next to "Process" button in Purchase Order Processing
  - Integrated email sending functionality into requisition approval workflow
  - Updated button styling: "Process & Email" is primary color, "Process" is secondary color
  - Fixed database schema by adding missing processed_at column to email queue table
  - Fixed email queue statistics function and import issues for proper queue display
  - Modified both requisition and purchase order email processing to close dialogs immediately
  - Email queuing now happens in background allowing users to continue with next tasks
  - Both "Process & Email" functions now provide instant feedback and queue emails asynchronously
  - Improved purchase order email functionality with immediate feedback and background processing
  - Removed loading states and spinners from email buttons to eliminate perceived blocking
  - Enhanced bulk email functionality with instant selection clearing and background queuing
  - All email operations now use setTimeout for truly asynchronous background processing
- July 7, 2025. Implemented comprehensive real-time live updating system with WebSocket infrastructure
  - Added WebSocket server with client connection management and real-time broadcasting
  - Created useWebSocket hook for automatic cache invalidation based on message types
  - Built useAutoRefresh hook for periodic data refresh with configurable intervals
  - Integrated real-time broadcasting throughout email queue system for instant status updates
  - Added live notifications for all email operations (queued, sent, failed) 
  - Enhanced email tracking page with 5-10 second auto-refresh for live monitoring
  - Updated orders and requisitions pages with auto-refresh for real-time data synchronization
  - Implemented real-time notification broadcasting for instant updates across all users
  - All data updates now trigger immediate UI refresh without requiring page reloads
  - WebSocket connections auto-reconnect on disconnect for continuous real-time functionality
- July 7, 2025. Implemented advanced email tracking and retry mechanism visualization
  - Created comprehensive email tracking page with real-time queue monitoring
  - Added queue statistics dashboard showing pending, processing, sent, and failed email counts
  - Implemented interactive email queue viewer with status tracking and retry progress bars
  - Built email logs viewer with filtering by type and status
  - Added one-click retry functionality for failed emails with visual progress tracking
  - Implemented manual queue processing trigger for immediate email processing
  - Added advanced filtering by status (pending, processing, sent, failed) and email type
  - Set up real-time updates with auto-refresh every 5-10 seconds for live monitoring
  - Restricted access to admin and finance users only for email tracking functionality
  - Enhanced error logging with detailed error messages and retry attempt tracking
- July 7, 2025. Enhanced email queue notifications and background processing
  - Added real-time notifications for all email queue events (queued, sent, failed)
  - Created bulk email processing notifications with success/failure counts
  - Updated single purchase order emails to use queue system with notifications
  - Implemented comprehensive email logging with type, entity ID, and user tracking
  - Set up background email processing with 30-second intervals and automatic retry
  - Added notification service integration for complete email lifecycle tracking
  - Fixed attachment serialization issues in email queue for PDF attachments  
  - Enhanced error logging for email queue debugging and troubleshooting
  - Updated requisition email routes to use background queue processing
  - Fixed bulk purchase order email functionality to use proper queue system
  - Resolved TypeScript errors in database update methods with proper type casting
  - Fixed CC recipient handling in multi-select email sending functionality
- January 2, 2025. Updated email system for subcontractor documentation reminders
  - Separated insurance and certification issues into distinct sections in email template
  - Changed company branding from "Civcon Civils Ltd" to "Civcon Civil Engineering Ltd"
  - Updated minimum public liability insurance coverage requirement to £10,000,000
  - Enhanced email template to clearly distinguish between insurance and certification issues
  - Updated both HTML and plain text email versions for consistency
  - Modified frontend toast notifications to show separate counts for insurance and certification issues
- January 1, 2025. Fixed subcontractor certification display and management system
  - Resolved query key structure issues preventing certification data from loading in UI
  - Added missing DELETE API route for certification deletion with proper cache invalidation
  - Made "View Certs" button functional with comprehensive certification dialog
  - Added status badges showing expiry status (VALID, EXPIRING, EXPIRED) for each certification
  - Fixed API route compatibility between frontend calls and backend endpoints
  - Enhanced certification management with add, view, and delete functionality
- January 1, 2025. Implemented comprehensive contextual help tooltip system
  - Created HelpTooltip component with procurement-specific explanations for all form fields
  - Added StatusBadgeWithHelp component combining status indicators with contextual help
  - Implemented help tooltips on key form fields (Project, Supplier, Delivery Method)
  - Added detailed explanations for all requisition and purchase order statuses
  - Integrated procurement process guidance throughout the application
  - Enhanced user experience with contextual explanations and workflow guidance
- June 30, 2025. Built comprehensive notification system for task management
  - Added notifications database table with user assignments, priorities, and status tracking
  - Created NotificationCenter component with bell icon and real-time unread count badge
  - Implemented notification management features (mark as read, delete, mark all as read)
  - Added automatic notification generation for requisition approvals and task assignments
  - Integrated notification center into header with 30-second refresh intervals
  - Built NotificationService for automated task allocation notifications
  - Added test functionality to create sample notifications for verification
- June 30, 2025. Enhanced decimal quantity support and automatic total calculation
  - Updated database schema from integer to numeric for all quantity fields
  - Added automatic total calculation to requisition and purchase order editing forms
  - Fixed backend validation to support decimal quantities (2.5, 1.25, 0.75, etc.)
  - Quantities now update totals automatically when changed in editing forms
  - Email functionality verified working with decimal quantities
- June 26, 2025. Added "Submit & Email to Finance" button to requisitions form
  - Sends email to procurement@civconcivils.co.uk with CC to requisition creator  
  - Includes PDF attachment and detailed requisition information
  - Uses same email infrastructure as existing requisition email functionality
- June 24, 2025. Initial setup
```

## User Preferences

```
Preferred communication style: Simple, everyday language.
```