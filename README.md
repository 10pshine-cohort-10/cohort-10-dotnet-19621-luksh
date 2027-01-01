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
- Search tasks by title or description
- Change a task's status with a dedicated endpoint, without touching its other fields
- Export tasks to CSV format
- Import tasks from CSV files with row-level validation and error reporting
- CSV support for quoted fields, commas, quotes and multiline values
- CSV formula injection protection during export
- CSV import limited to 500 data rows, 20 columns, 4096 characters per field and a maximum upload size of 1 MB
- Admin screen to list users and create new users or admins
- Default admin seeded from configuration

## Prerequisites

- .NET 10 SDK
- Node.js (LTS)
- SQL Server (the default connection string uses `localhost` with Windows authentication)

## Backend setup

Install the required .NET tools:

    dotnet tool install --global dotnet-ef
    dotnet tool install --global dotnet-sonarscanner

Run these commands from the repository root:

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

Backend:

    cd backend
    dotnet test

Frontend:

    cd frontend
    npm install
    npm run test:run

## CSV export and import

The task list provides **Export CSV** and **Import CSV** actions.

### Export

- Downloads the accessible tasks as `tasks.csv`.
- CSV includes title, description, status, priority, due date, category and assigned user.
- Export respects the user's task visibility permissions.
- CSV formula injection protection is applied to exported values.

### Import

- Select a `.csv` file using the Import CSV action.
- The CSV must contain a `Title` column.
- Supported optional columns: `Description`, `Status`, `Priority`, `DueDate` and `Category`.
- Due dates must use `yyyy-MM-dd` format.
- Status, priority and category values are validated.
- Valid rows are imported; invalid rows are reported with their row numbers.
- Maximum file size: 1 MB.
- Maximum data rows: 500.
- Maximum columns: 20.
- Maximum field length: 4096 characters.
- Imported tasks are assigned to the importing user.
- Categories must already exist before importing tasks that reference them.
- Import is not idempotent: importing the same CSV file again creates duplicate tasks.

Example CSV:

    Title,Description,Status,Priority,DueDate,Category
    Complete report,Prepare monthly report,Pending,High,2026-12-25,Work
    Review tasks,Check assigned tasks,InProgress,Medium,2026-12-28,Personal

## Code quality (SonarQube)

Run a local SonarQube Community Build at `http://localhost:9000`. Create the projects `task-management-backend` and `task-management-frontend`, then generate a token.

Set the token in your current PowerShell terminal. Do not commit or share it:

    $env:SONAR_TOKEN = "<your token>"

Run both scans from the repository root:

    .\scripts\sonar-backend.ps1
    .\scripts\sonar-frontend.ps1

The scripts run the backend (xUnit) and frontend (Vitest) tests with coverage before scanning.

## API documentation

When the API runs in Development, Swagger UI is available at:

`http://localhost:5101/swagger`

Use the Authorize button to paste a JWT from `POST /api/auth/login`.

## API overview

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public (rate limited) |
| GET | `/api/auth/me` | Authenticated |
| GET, POST | `/api/tasks` | Authenticated |
| GET, PUT, DELETE | `/api/tasks/{id}` | Authenticated (own tasks, or any for admins) |
| PATCH | `/api/tasks/{id}/status` | Authenticated (own tasks, or any for admins) |
| GET | `/api/tasks/dashboard` | Authenticated |
| GET | `/api/tasks/export` | Authenticated |
| POST | `/api/tasks/import` | Authenticated (CSV file upload) |
| GET | `/api/categories` | Authenticated |
| POST | `/api/categories` | Admin |
| GET, POST | `/api/admin/users` | Admin |

## Project structure

    backend/
      TaskManagement.Api/        ASP.NET Core Web API
      TaskManagement.Api.Tests/  xUnit tests
    frontend/                    React application
    scripts/                     SonarQube scan scripts
