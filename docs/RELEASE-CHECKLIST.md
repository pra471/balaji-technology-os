# Release checklist

- [ ] Repository is private.
- [ ] `npm run check` passes in CI.
- [ ] Review diff against current production Apps Script source.
- [ ] Verify manifest and OAuth scopes; remove unused scopes.
- [ ] Confirm Script ID and database ID are configured locally only.
- [ ] Back up Google Sheet database and Apps Script source.
- [ ] Run local mocked service tests.
- [ ] Push to a separate Apps Script test project first.
- [ ] Validate owner/admin identity and all negative access cases.
- [ ] Test employee identities (company Workspace and any intended consumer Gmail accounts).
- [ ] Verify private room membership enforcement using two different accounts.
- [ ] Verify Drive folder access, file upload limits and recording retrieval.
- [ ] Verify financial calculations and approval workflows.
- [ ] Confirm quotas, execution time and sheet growth are acceptable.
- [ ] Obtain explicit owner approval before updating production deployment.
- [ ] Preserve previous deployment version for rollback.

Passing local tests does not equal production readiness. Apps Script services, Workspace policy, deployment identity and quotas still require runtime validation.
