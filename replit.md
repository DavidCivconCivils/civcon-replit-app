# Civcon Office - Procurement Management System

## Overview
This project is a full-stack procurement management system for construction companies, aiming to streamline project, supplier, requisition, and purchase order management. It features authentication, role-based access, automated PDF generation, real-time updates, and email notifications. The vision is to provide an efficient, transparent, and secure platform to optimize procurement, reduce overhead, and enhance financial tracking in construction.

## User Preferences

Preferred communication style: Simple, everyday language.

**CRITICAL REQUIREMENT - System Updates Documentation:**
- **Always document changes before publishing** the application
- Create a changelog entry in the System Updates section (Users Page → System Updates Tab)
- Include version number, type (feature/improvement/bugfix), title, description, and impact
- Email all users about the changes after publishing
- Changes should be clear and understandable for non-technical users

**CRITICAL REQUIREMENT - Cross-Device Compatibility:**
- **Every change must work consistently across ALL devices** (desktop, tablet, mobile)
- When adding features or buttons to desktop view, ALWAYS add them to mobile/responsive views as well
- Test both desktop table views AND mobile card views for every UI change
- Never implement functionality that only works on one device type
- The application is used in the field on mobile devices, so mobile compatibility is essential

**Mobile-First Design (Suppliers Page)**:
- Adaptive layout: card-based on mobile (<768px), table on desktop (\u2265768px)
- Compact 56px sticky header with page title and count badge
- Full-width primary action button (48px height) on mobile
- Sticky search bar (44px height) that follows scroll on mobile
- Horizontal snap-scrolling filter chips (32px height, no wrapping)
- Touch-optimized card design: 16px padding, 12px radius, proper touch targets
- Inline email editing with touch-friendly pencil icon and save/cancel buttons
- All features work consistently across mobile and desktop

**Mobile-First Design (Supplier Details Panel)**:
- Priority-plus action bar pattern (Google/Apple style)
- Full-width Edit button on mobile (44px height), auto on desktop
- Three-dot overflow menu for Archive/Merge actions
- Title clamping (2 lines max) prevents overflow
- Keyboard accessible (Tab, Enter, Esc, arrows)
- 8px gap between buttons, all touch targets 44px minimum
- Responsive: inline layout on desktop (\u2265768px)

**Mobile-First Design (Training Matrix - Employee Details Panel)**:
- Priority-plus action bar pattern consistent with Supplier Details
- Desktop: inline Edit, Send Reminder, Delete buttons
- Mobile: full-width Edit button (48px height) + overflow menu for Send Reminder and Delete
- Touch-optimized action buttons with proper spacing
- Confirmation dialogs for destructive actions
- Individual employee actions work consistently across all devices

## System Architecture

### Frontend
- **Framework & Build**: React 18 with TypeScript, Vite.
- **UI/UX**: shadcn/ui on Radix UI, Tailwind CSS for styling. Features responsive, mobile-first design with iOS-inspired components and touch-optimized interfaces. Includes micro-interactions like hover lifts, click scales, shimmer effects, and interactive feedback.
- **State Management**: TanStack Query (React Query).
- **Routing**: Wouter.
- **Forms**: React Hook Form with Zod validation.
- **Real-time**: Client-side WebSocket hooks for cache invalidation and live data refresh.

### Backend
- **Runtime & Framework**: Node.js with TypeScript, Express.js for REST API.
- **Security**: Comprehensive encryption (database fields, API payloads), secure token generation, enhanced security headers (XSS, CSP, HSTS), and CSRF protection.
- **Authentication**: Passport.js (local strategy, session-based, database-backed sessions) with password hashing (Node.js crypto scrypt) and JWT for session security. Role-based access control (admin, finance, requester).
- **Database**: PostgreSQL with Drizzle ORM (type-safe schema, automatic migrations, foreign key constraints). All sensitive fields encrypted.
- **File Processing**: jsPDF for server-side PDF generation.
- **Email Service**: Secure email system using Nodemailer (Office 365 SMTP) with environment variables, queue, retry mechanism, and background processing.
- **Error Logging**: Centralized system for HTTP, database, and client-side errors, accessible via admin UI.
- **Real-time**: WebSocket server for broadcasting data changes, notifications, and status updates.

### Core Features
- **User Management**: Multi-role system (Admin, Finance, Operations & Project Management, Project Manager, Requester), registration, profile management. Active/Inactive user status with login blocking for inactive users. Admins and Project Managers can toggle user active/inactive status.
- **Project Management**: Tracking projects by contract numbers, dates, status, and budget.
- **Supplier Management**: Database with contact info, item catalogs, performance tracking, automatic depot creation, and account number tracking. Features comprehensive UX with inline email editing, duplicate detection, audit trail, slide-in details panel, type-ahead search, filter chips, and WCAG AA accessibility compliance.
- **Requisition System**: Multi-item requisitions, approval workflow, status tracking, PDF generation, email notifications, decimal quantities, and contextual help tooltips.
- **Purchase Order Management**: Creation from approved requisitions, PDF generation, tracking, integration with supplier/project data.
- **Performance Tracking**: Calculates days between requisition creation and delivery, displaying metrics.
- **Notification System**: Database-backed notification center with real-time updates, user assignments, and automated generation.
- **Contextual Help**: Integrated tooltip system for procurement-specific explanations.
- **Performance Optimizations**: Eliminated CSS animations, transitions, and backdrop blurs. Optimized dialog positioning, page transitions, API polling, and query caching. Implemented server-side pagination with database indexing and debounced search for large datasets.

## Database Environment Mapping

**CRITICAL — Two separate databases, never share them:**

| Environment | Secret to use | Purpose |
|---|---|---|
| Development (Replit workspace) | `DEV_DATABASE_URL` | Dev/staging Neon branch — safe for schema changes |
| Production (deployed app) | `DATABASE_URL` | Live production Neon database — never run db:push here |

- `npm run db:push` always targets `DEV_DATABASE_URL` only. There is **no fallback** to `DATABASE_URL` — this is intentional.
- To apply schema changes to production: run `bash scripts/migrate-prod.sh` manually. It will ask for confirmation before doing anything.
- The post-merge script (`scripts/post-merge.sh`) only runs `npm install` — it **never** runs migrations.

## External Dependencies

- **Database**: Neon (PostgreSQL serverless database).
- **Email Service**: Office 365 SMTP.
- **PDF Generation**: jsPDF.

## Agent Skills

### frontend-ui-ux (Designer-Turned-Developer)
When activated, I approach design work as a designer who learned to code - seeing what pure developers miss about spacing, color harmony, micro-interactions, and the "feel" that makes interfaces memorable.

**Design Process:**
1. Commit to a BOLD aesthetic direction before coding
2. Define purpose, tone (e.g., minimalist, luxury, playful, brutalist), constraints, and differentiation
3. Execute with precision and intentionality

**Aesthetic Guidelines:**
- Typography: Distinctive fonts, avoid generic (Arial, Inter, Roboto, system fonts)
- Color: Cohesive palettes with CSS variables, dominant colors with sharp accents
- Motion: High-impact moments, staggered reveals, scroll-triggering, surprising hover states
- Spatial: Unexpected layouts, asymmetry, grid-breaking, generous negative space
- Details: Atmosphere and depth via textures, gradients, shadows, decorative elements

**Anti-Patterns (NEVER):**
- Generic fonts or cliched color schemes (purple gradients on white)
- Predictable layouts and cookie-cutter design
- Lack of context-specific character

**Execution:** Match implementation complexity to aesthetic vision - elaborate for maximalist, restrained for minimalist. Each design should be unique and memorable.