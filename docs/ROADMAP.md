# Roadmap

Ordered by the PRD's release plan, adjusted for ITSM-only scope.

## Next (security and identity)
- TOTP two-factor sign-in, then SSO with Microsoft Entra ID / Okta (OIDC)
- Email verification and password reset emails
- Step-up MFA policies for privileged actions (FR-7.2)
- Edge rate limiting for sign-in and the Assistant

## Phase 2 completion (Assistant and Studio)
- Slack and Microsoft Teams intake with shared conversation history (FR-3.1)
- Streaming Assistant replies (first token under 3 s)
- Workflow Git provenance: each publish committed to a workflows repo with the commit SHA in the audit log (FR-2.2)
- Engineers can edit workflow steps directly, with the English summary flagged "code-edited"

## Phase 3 (proactive and learning)
- Opportunity Miner (S6): cluster ticket history, draft full automation packages
- Connector Hub and API Builder (S8): Okta, Jamf, Intune, Google Workspace connectors; OpenAPI-to-connector with scope review
- More Signals types: licence waste, configuration drift

## Phase 4 (scale)
- SIEM streaming (OCSF) with delivery health
- JIT access with automatic expiry; US/EU data residency
- ServiceNow / Jira Service Management import and coexistence
- HR and Finance workspaces on the same data model
