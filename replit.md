# Civcon Office - Procurement Management System

## Overview

This project is a full-stack procurement management system designed for construction companies. Its primary purpose is to streamline the management of projects, suppliers, requisitions, and purchase orders. Key capabilities include comprehensive authentication, role-based access control, automated document generation (PDFs), real-time updates, and an integrated email notification system. The business vision is to provide an efficient, transparent, and secure platform to optimize procurement processes, reduce manual overhead, and enhance financial tracking within the construction industry.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend
- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite
- **UI/UX**: shadcn/ui on Radix UI, Tailwind CSS for styling, responsive design with mobile-first approach, iOS-inspired components, touch-optimized interfaces, and comprehensive micro-interactions with delightful animations (hover lifts, click scales, shimmer effects, bounces, glows, and interactive feedback throughout the system).
- **State Management**: TanStack Query (React Query)
- **Routing**: Wouter
- **Forms**: React Hook Form with Zod validation
- **Real-time Updates**: Client-side WebSocket hooks for cache invalidation and live data refresh.

### Backend
- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js for REST API
- **Security**: Comprehensive encryption layer with database field encryption, API payload encryption, and secure token generation using environment-based encryption keys. Enhanced security headers (XSS protection, CSP, HSTS).
- **Authentication**: Passport.js (local strategy, session-based, database-backed sessions) with password hashing (Node.js crypto scrypt) and CSRF protection. Role-based access control (admin, finance, requester). JWT-based session security.
- **Database**: PostgreSQL with Drizzle ORM (type-safe schema, automatic migrations, foreign key constraints). All sensitive fields encrypted with DATABASE_ENCRYPTION_KEY.
- **File Processing**: jsPDF for server-side PDF generation.
- **Email Service**: Fully secure email system using ONLY environment variables (EMAIL_USER, EMAIL_PASS, EMAIL_HOST) with Nodemailer (Office 365 SMTP), email queue, retry mechanism, and background processing. Zero hardcoded credentials.
- **Error Logging**: Centralized system for HTTP, database, and client-side errors, accessible via admin UI.
- **Real-time Updates**: WebSocket server for broadcasting all data changes, including email queue operations, notifications, and status updates.

### Core Features
- **User Management**: Multi-role system (Admin, Finance, Operations & Project Management, Requester), registration, profile management, and email-based identification. Note: Operations role consolidated with project manager permissions (August 2025).
- **Project Management**: Tracking projects by contract numbers, dates, status, and budget.
- **Supplier Management**: Database with contact info, item catalogs, performance tracking, automatic depot creation/management with cascading information updates, and account number tracking for client identification.
- **Requisition System**: Multi-item requisitions, approval workflow, status tracking, PDF generation, email notifications, and support for decimal quantities. Includes contextual help tooltips.
- **Purchase Order Management**: Creation from approved requisitions, PDF generation, tracking, and integration with supplier/project data.
- **Performance Tracking**: Calculates days between requisition creation and delivery, displaying performance metrics and badges.
- **Notification System**: Database-backed notification center with real-time updates, user assignments, priorities, and automated generation for approvals and tasks.
- **Contextual Help**: Integrated tooltip system providing procurement-specific explanations for form fields and statuses.
- **Micro-interactions**: Comprehensive delightful hover and click animations throughout the system including animated cards, buttons, navigation elements, and form controls. Features shimmer effects, bounce animations, scale transitions, and interactive feedback.

## External Dependencies

- **Database**: Neon (PostgreSQL serverless database) with comprehensive encryption
- **Email Service**: Office 365 SMTP (fully secured with environment variables only)
- **PDF Generation**: jsPDF (client-side for document creation)

## Security Implementation (Post-Breach Hardening)

### Encryption Layer
- **Database Encryption**: All sensitive database fields encrypted using DATABASE_ENCRYPTION_KEY with salted XOR encryption
- **API Encryption**: Request/response payload encryption using API_ENCRYPTION_KEY for sensitive endpoints
- **Session Security**: JWT_SECRET for secure session management and token generation

### Email Security
- **Zero Hardcoded Credentials**: All email authentication uses environment variables exclusively
- **Required Environment Variables**: EMAIL_USER, EMAIL_PASS, EMAIL_HOST, EMAIL_PORT
- **Secure Transporter**: Enhanced SMTP configuration with TLS and secure authentication

### Access Control Enhancement
- **Purchase Order Deletion**: Restricted to admin users only (finance users cannot delete)
- **Audit Trail Security**: Only admin users can view purchase order audit trails
- **Smart Delete Confirmation**: Comprehensive confirmation system with mandatory deletion reasons

### Security Headers
- **XSS Protection**: X-XSS-Protection header enabled
- **Clickjacking Protection**: X-Frame-Options set to DENY
- **Content Security Policy**: Strict CSP headers implemented
- **HSTS**: HTTP Strict Transport Security enforced
- **MIME Type Protection**: X-Content-Type-Options set to nosniff