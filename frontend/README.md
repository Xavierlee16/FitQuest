# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

## Activity History

Run the backend and `npm run dev` in this frontend directory. Activity History
uses React Query and Axios to request `/api/activities`; Vite forwards this to
`http://127.0.0.1:3300/activities`, matching the isolated local backend setup.
If your backend uses a different port, set `ACTIVITIES_API_TARGET` before starting
Vite (for example `ACTIVITIES_API_TARGET=http://127.0.0.1:3000 npm run dev`).
Production hosting must route `/api/activities` to the backend; Vite's development
proxy is not included in the built static files.

The view includes loading, retryable error, and empty states. Optional distance
and notes are shown when present, including zero distance. Dates retain the
recorded calendar date. Numeric values are displayed as returned because the API
does not specify duration or distance units.

## Supabase login setup

Use Node 22 or newer (verified with Node 24), as required by the Supabase client.

Copy `.env.example` to ignored `.env.local`. Set `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` from your development Supabase project's public
settings. Never place a service-role/secret key in a `VITE_` variable: Vite embeds
these values in the browser bundle. `ACTIVITIES_API_TARGET` continues to point to
the local NestJS backend (default `http://127.0.0.1:3300`). Restart Vite after editing.
The backend's `SUPABASE_URL` must identify this same project, configured with an
asymmetric ES256/RS256 Auth signing key. No Supabase database access is used.

Enable email/password signup in the development Supabase Auth project and allow
`http://localhost:5173/login` as a redirect URL (adjust for your actual local origin).
Signup shows an email-confirmation message when confirmation is enabled. Confirm
then log in. Supabase handles session persistence and token refresh. Auth routes
are `/login` and `/signup`; all fitness routes are protected. Logout signs out the
current browser session. Axios attaches the current token only to local `/api/`
requests. A rejected current token signs out locally; an old response cannot sign
out a newer token. NestJS validates identity and ownership independently.

Each authenticated identity gets its own React Query client. Logout/account change
unmounts and clears the previous cache, so existing feature keys and invalidations
stay useful without displaying another account's data. Profile username now loads
from `/profile` and saves there; old browser-local display names are not imported.

```bash
cd /Users/xavierlee/fitquest-v2/frontend
npm run dev
```

The application requires the prepared backend migrations before authenticated API
requests work. `npm test`, `npm run build`, and `npm run lint` require no live auth
service or database. Full signup/confirmation/login must be checked separately
against your configured development Supabase project.

## Connections

Profile includes Find people, Following, Followers and Friends views. Search is
submitted explicitly and capped at 20 username matches. Follow/Unfollow uses the
existing authenticated Axios transport. Successful mutations invalidate `['social']`
so both search results and connections refresh; fitness queries are unaffected.
The existing per-account QueryClient also isolates these queries on logout or
account change. Relationship flags and mutual Friend status come from the backend;
there is no separate friendship request or stored Friends state.
