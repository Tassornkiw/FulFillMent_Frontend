# Fulfillment Management Frontend

React + Vite frontend. Environment-specific settings come only from `config.js`; `.env` is not used for app settings.

For another Codex account or a new session, start with [AGENTS.md](AGENTS.md) and
the [current project handoff](../Document/HANDOFF.md). The cross-project entry
point and kickoff prompt are in [Document/START_HERE.md](../Document/START_HERE.md).

For synthetic orders after provider intake, see the [Amaze/Mirakl test-data scripts](scripts/test-data/README.md): 35 Unconfirmed and 350 Pending orders dated October 8-10, 2026.

## Session lifecycle

The Backend `appsettings.json` section `Session` controls the policy. Defaults are
16 hours per login, 30 minutes without user input, an idle warning 2 minutes before
logout and an absolute warning 10 minutes before the cap:

```json
"Session": {
  "IdleTimeoutMinutes": 30,
  "AbsoluteTimeoutHours": 16,
  "IdleWarningMinutes": 2,
  "AbsoluteWarningMinutes": 10
}
```

After deploying this support, edit that section on the Backend server and restart
the API to change the policy; no Frontend or Backend rebuild is needed. Environment
specific appsettings files and environment variables can override these values.
Timeouts must be positive; warnings must be non-negative and shorter than their
timeout. A zero warning disables the advance warning. Invalid settings stop startup.
The Frontend receives deadlines and durations from the Backend and uses them for
both timers and warning text. These settings are not part of Frontend `config.js`.
At the cap, a password dialog pauses protected actions while retaining the current
page, unsaved form values and open Order dialogs. A correct password issues a new
token for the same account and resumes work. Failed mutations are not automatically replayed.

After password renewal, profile verification keeps the already verified page and
open Order dialogs mounted. Pending checks and connection/server errors block
interaction through the session dialog; Retry checks the profile again without
discarding unsaved form state. First entry and navigation to a different route
still wait for successful verification before mounting the protected page. An
invalid/idle-expired session returns to login, and freshly checked permissions
apply when verification succeeds.

Keyboard, pointer, scroll and touch activity in visible tabs renews idle time at most
once per minute. Timers, logging and an open idle tab do not keep the session alive.
Activity, token renewal and logout are shared across tabs. Backend UTC deadlines
are used for warnings; resuming a suspended tab checks whether it already expired.

Requires the matching backend changes and migration
`Database/Migrations/20261005_session_lifecycle.sql`, followed by
`Database/Migrations/20261006_configurable_session_policy.sql`. Apply them before
updating the API. The new migration adds policy-aware procedures and retains the
earlier signatures during rollout. Deploy the Backend and Frontend once to enable
configuration, then restart the API. UAT/production need the migration separately.

Changing the absolute timeout affects new logins and password renewals; existing
tokens retain their stored expiry and issued lifetime. A changed idle policy applies
to existing sessions on the next server check. Open pages receive refreshed timing
on profile/activity responses; reload after a policy change to fetch it immediately.

`src/hooks/useSessionLifecycle.js` owns the session timers, activity throttle,
cross-tab timing events and confirmation/logout actions. `src/hooks/useSessionDialog.js`
owns dialog focus and temporarily makes background pages and Order portals inert,
preserving their mounted state. `src/components/SessionLifecycle.jsx` renders the
warning and password form using these hooks.

## Local development

```powershell
npm ci
npm run dev
```

Edit `public/config.js` for your local API URL and app name:

```js
window.__RUNTIME_CONFIG__ = {
  APP_ENV: "local",
  API_BASE_URL: "https://localhost:7066",
  APP_NAME: "Fulfillment Management",
  LOG_LEVEL: "debug",
  API_TIMEOUT_SECONDS: 30,
  API_LONG_TIMEOUT_SECONDS: 120
};
```

`APP_ENV` supports `local`, `uat`, and `production`. The login page and app header show LOCAL/UAT badges. Production has no environment badge. `LOG_LEVEL` supports `debug`, `info`, `warn`, and `error`; when omitted it defaults to `debug` for local and `info` otherwise.

## Build and deploy to IIS

```powershell
npm run build
npm run configure -- --env uat --api https://api-uat.example.com
```

Replace the example URL with the actual Backend address. For Production use `--env production` and its API URL. Optional arguments: `--name "Your app name"` and `--log-level info`.

The configure command changes only `dist/config.js`; it does not rebuild JavaScript. Copy the configured contents of `dist` to the IIS site. If deploying a ZIP, create it **after configuring**:

```powershell
Compress-Archive -Path .\dist\* -DestinationPath .\dist.zip -Force
```

The same compiled application can be reused on UAT and Production by configuring `dist/config.js` separately before each deployment. `npm run build` copies the local config again, so run configure after every build. Existing ZIP files are not updated automatically.

You can also edit `config.js` on the deployed server and reload the page. The IIS `web.config` disables caching for this file. Keep this cache policy if another reverse proxy or CDN is introduced.

Startup validates required settings and blocks missing/invalid config, loopback API URLs in UAT/Production, and loopback API URLs when the frontend is opened from a non-loopback host. This prevents an unconfigured deployment from calling the user's own localhost. Local APIs accessed over a LAN should use their reachable LAN address.

To inspect the configured environment, use `window.__RUNTIME_CONFIG__` in the browser console. To verify the API address actually used, inspect Request URL in DevTools Network. Vite's build mode describes how the bundle was built; `APP_ENV` describes its deployment.

## Source structure

Business features keep their pages, API modules, components, styles and feature
tests together under `src/features/`:

```text
src/features/
  orders/            api/ components/ hooks/ pages/ utils/
  user-management/   api/ components/ hooks/ pages/
  order-integration/ api/ components/ hooks/ pages/
```

`user-management/pages` contains Users, Roles and their common management screen.
Its editor and delete dialog live in `components`; its API owns management
snapshots and mutations. `order-integration/pages` contains the connected-channel
screen; `components` contains the Amaze Preview panel; its API owns channel reads,
provider fetches and previews. Tests for these pages/components are beside them.
`App.jsx` imports the routed pages directly from their feature folders.

`useUserManagement` owns management requests and editor/delete state;
`useManagementTable` owns filtering, sorting and pagination. `useOrderIntegration`
owns channel loading and fetch state, preserving token checks and cancellation.

`Layout` composes `LayoutSidebar`, `LayoutHeader` and the protected route outlet.
`useVerifiedSession` owns profile verification and cross-tab login events. The
session lifecycle hooks still own deadlines and password renewal; verification
keeps drafts and dialogs mounted while temporarily blocking interaction.

`OrderConfirmationDialog` shares focus, backdrop dismissal and busy-state close
protection for four Order confirmation dialogs. Each caller retains its own text,
confirm action and workflow.

Tests run only from `src/**/*.test.{js,jsx}`. Artifacts and temporary backup copies
are excluded from lint and tests. Run `npm test`, `npm run lint` and `npm run build`
to verify changes.

Order-specific code and its tests live in `src/features/orders/`:

- `pages/`: the Orders screen and its stylesheet.
- `components/`: the table, filters, pagination and Order dialogs.
- `api/`: Order operations and report requests.
- `hooks/`: list loading and pagination (`useOrders`), selection (`useOrderSelection`),
  status changes (`useOrderActions`) and document workflows (`useOrderReports`).
- `utils/`: product parsing and grouping by SKU, name and unit.

`OrdersPage` connects these hooks to the UI. Action and report hooks retain their
dialog state during list refreshes and reauthentication. Shared auth, API transport,
configuration and UI helpers remain outside the feature.

Shared authentication, request transport and validation primitives stay in
`src/api`; configuration stays in `src/config`. Layout, session UI and generic
components/hooks/utilities stay in their shared folders. Login remains in
`src/pages`. Feature API modules call the shared request helpers. Cross-feature
transport/session regression tests stay with the shared API and session code.

Shared presentation helpers live in `src/utils`: `numberFormat.js` formats money
with two decimal places and quantities with up to three; `orderPresentation.js`
owns status labels/classes and channel classes used across features.
`localDateTime.js` validates and parses local date/time input and formats local
Order timestamp text without changing its timezone. Table, detail and Pick List
use the same product parser, including legacy `products` fallback data.

Keep a component's reusable styles beside it (`DayFirstDateTimeInput.css`, for
example). Page styles retain responsive overrides, while base rules contain the
current design directly; avoid appending another copy of a base selector to
override an earlier design.

## Shared API requests

`src/api/client.js` handles request IDs, logging, the current bearer token,
network failures and session expiry. `src/api/request.js` provides `requestJson`
and `requestBlob` for API modules. Use the `json` option to serialize a request
body and set its content type; pass an `errorMessage` for the endpoint's fallback.

Both helpers retain HTTP status, backend error codes and response details on
errors. JSON endpoints can opt into nullable bodies with `allowEmpty` and
integration envelopes with `checkSucceeded`. Document requests return a blob and
headers, allowing report APIs to retain document numbers and label counts.
Pick List recovery and session storage remain in their respective API modules.

Requests have a deadline covering the network response and its JSON/PDF body.
`API_TIMEOUT_SECONDS` defaults to 30 for normal requests;
`API_LONG_TIMEOUT_SECONDS` defaults to 120 for PDFs, Integration order fetches and
Integration previews. Both are optional whole numbers between 1 and 600 in
`config.js`. Edit the deployed file and reload the page to change them without a
rebuild, or use configure options `--api-timeout-seconds` and
`--api-long-timeout-seconds`. These are request deadlines, separate from the
Backend session policy.

Pass a caller `signal` to cancel a read when its page or filters change. Orders
aborts superseded reads and ignores their results/errors. Caller cancellation
retains its `AbortError`; a deadline produces `TimeoutError` with code
`request_timeout`, releases loading state and retains the login session. Requests
are not automatically retried. After a timeout during a write or document
generation, check the latest data before repeating the action: aborting the browser
request does not guarantee that the Backend stopped processing it.

## Order workflow recovery

Requires the matching Backend and both new migrations, applied before updating
the API: `Database/Migrations/20261008_order_workflow_contract.sql`, then
`Database/Migrations/20261008_mutation_operations.sql`. Deployment and administrator
reconciliation are documented in the Backend's `ORDER_WORKFLOW_CONTRACT.md`.

Picking displays only eligible Picking Orders. Group metadata separates matched
rows from full-document membership/revision; Reprint confirmation explains that
the current full PDF can include Orders outside the filter. Individual checkboxes
allow a large Pick List to be processed in a batch within the server's 50-Order
Shipping Label limit. The UI shows the selected count and disables oversized
creation; each request retains the Backend's atomic batch behavior.

`src/api/mutation.js` persists an operation ID before Order/Pick List/Shipping
Label writes. Lost responses, timeouts, malformed successful responses and server
errors keep a user-scoped pending record across reloads. `useMutationRecovery`
checks `GET /api/operations/{id}` without replaying the POST, pauses further
mutations and offers Reprint for a committed document. Terminal results are
acknowledged only after loading the latest Order list successfully. Running is
polled for up to 10 minutes; Unknown/missing results require further checking or
administrator reconciliation.

Document transport validates `application/pdf`, a nonempty PDF signature and
required creation headers. Pick List creation/regeneration requires
`X-Pick-List-Number`; Shipping Label creation requires `X-Shipping-Label-Count`
equal to the submitted count. HTML fallback pages and missing headers enter the
recovery flow instead of displaying success. Reprint/download still validate PDF
content. Quantity formatting preserves three decimal places in both UI and PDF.

Actual Backend HTTP fixtures live in `src/test/contracts/orderWorkflow.json` and
are regenerated by `tools/OrderStatusPreviewChecks` in an isolated synthetic
database. `src/api/backendContract.test.js` validates those responses through the
Frontend API contract.

## Validation

Successful JSON responses are validated in API modules before entering page state
or session storage. Orders checks rows/items, tab counts, pagination and action
results; User Management requires a snapshot after reads and mutations; Integration
checks channel rows and nested Preview results. The raw provider response retains
its provider-specific structure. Auth requires the user identity, issued token for
login/renewal and session deadlines/policy before saving a session. The older
Backend's omitted absolute lifetime duration retains its existing generic label;
malformed supplied durations are rejected. Nullable/optional presentation fields and additional
Backend fields remain supported. Malformed JSON or shapes produce a readable
`invalid_response` error through each screen's existing error/retry UI. They do not
become empty successful results or trigger automatic retries.

Each protected page has an Error Boundary below Layout, so render/lifecycle errors
show a recovery message while the menu and session controls remain available.
Changing routes resets the page boundary. The app also has an outer boundary for
Login/Layout failures, imported after runtime configuration validation. Recovery
offers a full reload (unsaved inputs are cleared); failed actions are not replayed.
Errors are logged through the shared logger without exposing internal messages in
the fallback UI. Async/API errors continue through their normal screen handlers.

```powershell
npm test
npm run lint
npm run build
```
