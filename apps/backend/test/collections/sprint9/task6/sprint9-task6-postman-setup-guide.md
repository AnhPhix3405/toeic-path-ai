# Sprint 9 — Task 6 Postman & Newman CLI Setup Guide

## 1. Prerequisites
- Existing Docker containers running (`toeic-path-ai-postgres` on port `5400`, `toeic-path-ai-redis` on port `6379`) — **Rule `#1001`**.
- Backend server running on `http://localhost:3000` (`pnpm --filter backend start:dev` or `node apps/backend/dist/main.js`).
- `newman` CLI installed globally (`newman --version`).

## 2. Seed Test Data (Idempotent)
```powershell
pnpm --filter backend exec ts-node test/collections/sprint9/task6/seed-sprint9-postman.ts
```
Creates:
- `spr9.student1@example.com` (`Password123!`) — Main closed-loop flow + 2 pre-seeded due `review_schedules` (1 overdue, 1 due today VN).
- `spr9.student2@example.com` (`Password123!`) — Clean Cold Start student.
- `spr9.teacher@example.com` (`Password123!`) — RBAC negative guardrails (`403`).
- 12 published questions across Parts 1 (`content: null` per `#1002`), 3 (`QuestionGroup`), and 5.

## 3. Execute Master Postman Collection via Newman CLI (Rule `#777`)
```powershell
newman run apps/backend/test/collections/sprint9/task6/sprint9-comprehensive-e2e.postman_collection.json --env-var "baseUrl=http://localhost:3000/api/v1"
```
Expected: **0 failed requests, 100% assertions PASS**.

## 4. Cleanup Seed Data (FK-Safe Order)
```powershell
pnpm --filter backend exec ts-node test/collections/sprint9/task6/seed-sprint9-postman.ts -- --cleanup
```
