# Simple Medicine & Meal Tracker

A mobile-first, elderly- and child-friendly Medicine & Meal Reminder application built with React, TypeScript, Tailwind CSS, PWA notifications, and Supabase PostgreSQL.

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure Supabase (Recommended for Cloud Sync & Auth)**
   - Create a project at [supabase.com](https://supabase.com).
   - Open the Supabase SQL Editor and run [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
   - Copy `.env.example` to `.env` and fill in your credentials:
     ```env
     VITE_SUPABASE_URL=https://your-project-id.supabase.co
     VITE_SUPABASE_ANON_KEY=your-anon-key-here
     ```
   - *(Note: If `.env` is not configured yet, the app automatically runs in local device storage mode so you can test every feature immediately.)*

3. **Run the development server**
   ```bash
   npm run dev
   ```

4. **Run tests & production build**
   ```bash
   npm test
   npm run build
   ```