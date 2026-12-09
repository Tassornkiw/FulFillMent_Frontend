# Fulfillment frontend instructions

- This workspace is the React/Vite frontend. The sibling backend is `../FulFillMent_Backend`; central project memory is `../Document`.
- Start with this file and `../Document/HANDOFF.md`. Use `README.md` for local frontend setup; `../Document/START_HERE.md` is the account-independent entry point. Read deeper docs only for the affected task.
- Use the user's current objective. Historical reviews are not an automatic backlog; October 7 findings have later completion reports.
- Runtime app settings come from `public/config.js`, not .env. Build copies local config; configure dist after every build. Keep config.js uncached.
- Keep features under `src/features/{orders,user-management,order-integration}` and shared transport/session/config outside features. Use shared request/validation/mutation helpers instead of ad hoc fetch/retry code.
- Preserve numeric orderId identity, source-number display, server workflow policy, eligible Picking selection and full-document Reprint counts/revisions.
- Preserve session drafts/dialogs during renewal/verification, cross-tab synchronization and backend-owned deadlines. Do not replay failed/uncertain mutations automatically or discard pending operation recovery state.
- Preserve JSON/PDF contract validation. Update matching backend/fixtures when changing a contract; do not weaken validators to hide a backend inconsistency.
- Respect .editorconfig and existing code/style organization. Avoid duplicate CSS overrides and backup copies inside active source.
- Checks for application changes: affected tests, then appropriate `npm test -- --maxWorkers=1`, `npm run lint`, `npm run build`. Vitest includes only src tests. See central setup for sandbox TEMP/TMP handling.
- No Git metadata existed here on 2026-10-09. Recheck before using Git; preserve user changes and historical artifacts. Do not treat artifact baseline copies as the application.
- Work autonomously on requested edits/checks. Determine live deployment/data-change authorization from the user's task; document preparation alone does not request deployment.
- At task completion update `../Document/HANDOFF.md` with exact results, remaining work and actual deployment status. Keep this file for stable working rules, not a growing task log.
