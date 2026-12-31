# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
## Real-time updates (SignalR)

The API exposes a SignalR hub at `/hubs/tasks`. Only signed-in users can connect (the JWT is sent as the `access_token` query string value, because browsers cannot set headers on a WebSocket). When a task is created, edited or deleted, or its status changes, the server sends a `TaskChanged` message to the assigned user and to admins. The React app then refreshes the task list, the task details and the dashboard without a page reload. Live updates are optional: if the connection cannot be made, the pages work as before.

## Defaults and feedback

- On startup the API creates the categories Work, Personal and Study if there are no categories yet.
- The UI shows a short confirmation message after creating, editing or deleting a task and after changing its status.