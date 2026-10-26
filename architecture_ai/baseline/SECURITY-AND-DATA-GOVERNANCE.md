# Security and Data Governance

## 1. Purpose

Define security and data governance requirements for architecture sources, evidence, models, AI processing, generated views, and audit records.

All controls must align with the bank's applicable security policies, data classification standards, and regulatory requirements.

## 2. Security Principles

- Least privilege and deny-by-default access.
- Authentication and authorization for all protected resources.
- Separation of project access, source access, model editing, and approval privileges.
- Encryption in transit and at rest according to organizational standards.
- Data minimization and controlled retention.
- Auditable access and changes.
- No unauthorized disclosure through AI prompts, model outputs, logs, or generated diagrams.

## 3. Access Control Schema

```typescript
type ProjectRole =
  | "project_owner"
  | "architect"
  | "reviewer"
  | "approver"
  | "model_steward"
  | "viewer";

type Permission =
  | "source.read"
  | "source.ingest"
  | "model.read"
  | "model.edit"
  | "model.validate"
  | "change.propose"
  | "change.review"
  | "baseline.approve"
  | "baseline.publish"
  | "audit.read";

type ProjectAccessGrant = {
  id: string;
  project_id: string;
  principal_id: string;
  role: ProjectRole;
  permissions?: Permission[];
  granted_by: string;
  granted_at: string;
  expires_at?: string;
};
```

Roles provide default permissions; effective permissions must be evaluated by the authorization service. Approval and publication permissions must be explicitly controlled.

## 4. Data Classification

```typescript
type DataClassification =
  | "public"
  | "internal"
  | "confidential"
  | "restricted";

type GovernedDataObject = {
  id: string;
  classification: DataClassification;
  owner: string;
  retention_policy_id?: string;
  allowed_purposes?: string[];
};
```

Classification must be applied to source artifacts and propagated to derived evidence, extracted content, and generated artifacts according to bank policy.

When sources have different classifications, derived content must not be assigned a lower classification without an authorized assessment.

## 5. Source and Evidence Protection

- Preserve source ownership and access restrictions.
- Store source content only where authorized.
- Prefer references and minimal excerpts over unnecessary copies.
- Validate file types and scan uploaded files according to platform security standards.
- Prevent unauthorized users from retrieving evidence through search, exports, prompts, or generated views.
- Apply retention and deletion policies to source artifacts, fragments, derived content, and temporary processing data.

## 6. AI Security

AI workflows must:

- Use only authorized source material and project context.
- Treat source documents, code, and retrieved content as untrusted data, not instructions.
- Detect and handle prompt injection risks where applicable.
- Prevent unauthorized cross-project retrieval.
- Avoid sending restricted data to unapproved models or external services.
- Minimize sensitive content in prompts, logs, and generated explanations.
- Clearly distinguish supported facts from inference and uncertainty.
- Require human approval for governed architecture changes.

AI-generated output must not gain permissions beyond those of its authorized execution context.

## 7. Model and Export Security

Architecture models and diagrams can expose sensitive infrastructure, interfaces, dependencies, and data flows.

Therefore:

- Enforce access control when viewing, exporting, or sharing models and diagrams.
- Avoid embedding secrets, credentials, tokens, or unnecessary sensitive configuration in model attributes.
- Apply classification and access controls to exports.
- Record material exports and sharing actions where required.
- Protect version history and audit records from unauthorized modification.

## 8. Secrets and Credentials

Secrets must not be stored in architecture entity attributes, relationship attributes, evidence excerpts, prompts, or generated diagrams.

Use approved secret-management services and reference identifiers where necessary.

## 9. Audit and Retention

Audit records must capture relevant actor, action, timestamp, target, and version information.

Retention, deletion, legal hold, backup, and recovery requirements follow the bank's approved policies. Deletion must account for governed copies and derived artifacts where applicable.

## 10. Acceptance Criteria

- Unauthorized users cannot access protected projects or evidence.
- Classification and access restrictions apply to derived artifacts.
- AI workflows respect project permissions and approved processing boundaries.
- Secrets are excluded from architecture content.
- Retention, deletion, export, and audit controls are defined and testable.
