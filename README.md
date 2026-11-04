# SplitIQ

**Split expenses with friends. Keep group balances clear.**

SplitIQ is a full-stack expense-sharing web application built with React and Firebase. It helps groups record shared expenses, understand who owes whom, and keep track of settlements and group activity.

## What it does

- **Create and join groups** to manage shared expenses with friends or housemates.
- **Record shared expenses** with participants and supported split types.
- **Track balances and settlements** so members can see what they owe or are owed.
- **View group analytics and reports** to understand spending by category, member and time period.
- **Stay up to date** through group activity and notifications.
- **Manage recurring expenses** and review group history.
- **Manage your account and preferences** through a dedicated settings area.

## Screens and workflows

The application includes a landing and login flow, a dashboard, group management, group details, analytics, reports, activity, notifications, settings and invitation-based group joining.

## Tech stack

| Area | Technologies |
|---|---|
| Frontend | React 19, JavaScript, React Router |
| Backend services | Firebase Authentication, Cloud Firestore |
| Hosting | Firebase Hosting |
| Testing | Jest / React Testing Library |
| Development tooling | Create React App, npm |

## Architecture

SplitIQ is a client-side React application. Firebase Authentication provides user sign-in, while Cloud Firestore stores application data and supports live data subscriptions. React Router handles navigation and protected application routes.

Firestore security rules enforce authenticated access and validate important operations involving user profiles, groups, expenses, recurring expenses, settlements, notifications and invitations.

## Run locally

### Prerequisites

- Node.js and npm
- Access to a Firebase project configured for the application

### Setup

```bash
git clone https://github.com/rahulg1507/splitiq.git
cd splitiq
npm install
```

Configure the Firebase client settings expected by `src/firebase/config` using your own Firebase project. Do not commit private credentials or production secrets.

Start the development server:

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000).

### Tests and production build

```bash
npm test
npm run build
```

The test command uses the Create React App test runner. The production build is generated in the `build/` directory.

## Project structure

```text
src/
  components/   Shared UI components and dialogs
  hooks/        Reusable React hooks
  pages/        Application routes and screens
  utils/        Expense calculations, analytics and reporting helpers
  firebase/     Firebase client configuration
```

## Security notes

- Firestore rules require authentication for protected user and group data.
- Group data access is scoped to group membership.
- Expense, settlement and notification writes are subject to rule validation.
- Configure Firebase using your own project credentials when running locally.

## Scope

SplitIQ is a personal software project and is not a financial institution or payment processor. It helps users record and reason about shared expenses; it does not move money between users.

## Author

**Rahul Ganesh** — [GitHub](https://github.com/rahulg1507)
