# Task Management Tool

A web-based task management system built with ASP.NET Core and React. Users register, log in and manage their tasks. Admins see every task and can create users.

## Tech stack

- **Backend:** ASP.NET Core Web API (.NET 10), Entity Framework Core, SQL Server
- **Auth:** JWT bearer tokens, role-based access (User, Admin)
- **Logging and errors:** Serilog, global exception handler (problem details)
- **Tests:** xUnit (SQLite in-memory database)
- **Frontend:** React (Vite), Material UI, React Router, axios

## Features

- Register and log in, with login rate limiting
- Task CRUD with priority, category, due date and assignee
- Role-based visibility: users see only their tasks, admins see all
- Dashboard with Pending, In Progress and Completed counts
- Task list filters (status, priority, category)
- Admin screen to list users and create new users or admins
- Default admin seeded from configuration

## Prerequisites

- .NET 10 SDK
- Node.js (LTS)
- SQL Server (the default connection string uses `localhost` with Windows authentication)

## Backend setup

Run these commands from the repository root:

    dotnet tool install --global dotnet-ef
    cd backend/TaskManagement.Api
    dotnet user-secrets init
    dotnet user-secrets set "Jwt:Key" "<a random string of at least 32 characters>"
    dotnet user-secrets set "SeedAdmin:Email" "admin@example.com"
    dotnet user-secrets set "SeedAdmin:Password" "<a strong password>"
    dotnet ef database update
    dotnet run

The API listens on `http://localhost:5101`. Secrets are stored in user-secrets and are never committed. On first start the default admin is created if no admin exists.

## Frontend setup

    cd frontend
    npm install
    npm run dev

Open `http://localhost:5173`. The Vite dev server proxies `/api` to the backend, so start the API first.

## Running the tests

    cd backend
    dotnet test

## API overview

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public (rate limited) |
| GET | `/api/auth/me` | Authenticated |
| GET, POST | `/api/tasks` | Authenticated |
| GET, PUT, DELETE | `/api/tasks/{id}` | Authenticated (own tasks, or any for admins) |
| GET | `/api/tasks/dashboard` | Authenticated |
| GET | `/api/categories` | Authenticated |
| POST | `/api/categories` | Admin |
| GET, POST | `/api/admin/users` | Admin |

## Project structure

    backend/
      TaskManagement.Api/        ASP.NET Core Web API
      TaskManagement.Api.Tests/  xUnit tests
    frontend/                    React application
