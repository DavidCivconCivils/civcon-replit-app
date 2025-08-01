# Civcon Office - Procurement Management System

## Overview

This project is a full-stack procurement management system designed for construction companies. Its primary purpose is to streamline the management of projects, suppliers, requisitions, and purchase orders. Key capabilities include comprehensive authentication, role-based access control, automated document generation (PDFs), real-time updates, and an integrated email notification system. The business vision is to provide an efficient, transparent, and secure platform to optimize procurement processes, reduce manual overhead, and enhance financial tracking within the construction industry.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend
- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite
- **UI/UX**: shadcn/ui on Radix UI, Tailwind CSS for styling, responsive design with mobile-first approach, iOS-inspired components, and touch-optimized interfaces.
- **State Management**: TanStack Query (React Query)
- **Routing**: Wouter
- **Forms**: React Hook Form with Zod validation
- **Real-time Updates**: Client-side WebSocket hooks for cache invalidation and live data refresh.

### Backend
- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js for REST API
- **Authentication**: Passport.js (local strategy, session-based, database-backed sessions) with password hashing (Node.js crypto scrypt) and CSRF protection. Role-based access control (admin, finance, requester).
- **Database**: PostgreSQL with Drizzle ORM (type-safe schema, automatic migrations, foreign key constraints).
- **File Processing**: jsPDF for server-side PDF generation.
- **Email Service**: Nodemailer (Office 365 SMTP) with an email queue, retry mechanism, and background processing.
- **Error Logging**: Centralized system for HTTP, database, and client-side errors, accessible via admin UI.
- **Real-time Updates**: WebSocket server for broadcasting all data changes, including email queue operations, notifications, and status updates.

### Core Features
- **User Management**: Multi-role system (Admin, Finance, Requester), registration, profile management, and email-based identification.
- **Project Management**: Tracking projects by contract numbers, dates, status, and budget.
- **Supplier Management**: Database with contact info, item catalogs, performance tracking, and automatic depot creation/management with cascading information updates.
- **Requisition System**: Multi-item requisitions, approval workflow, status tracking, PDF generation, email notifications, and support for decimal quantities. Includes contextual help tooltips.
- **Purchase Order Management**: Creation from approved requisitions, PDF generation, tracking, and integration with supplier/project data.
- **Performance Tracking**: Calculates days between requisition creation and delivery, displaying performance metrics and badges.
- **Notification System**: Database-backed notification center with real-time updates, user assignments, priorities, and automated generation for approvals and tasks.
- **Contextual Help**: Integrated tooltip system providing procurement-specific explanations for form fields and statuses.

## External Dependencies

- **Database**: Neon (PostgreSQL serverless database)
- **Email Service**: Office 365 SMTP
- **PDF Generation**: jsPDF (client-side for document creation)