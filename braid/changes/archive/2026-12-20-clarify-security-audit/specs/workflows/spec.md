## ADDED Requirements

### Requirement: Bound a security review to the requested change

Security audit SHALL keep a change-only review read-only and in chat by default. It SHALL identify the comparison and exclusions, distinguish new issues from existing ones and disclose missing context. An explicit full audit or artifact request SHALL use the existing full workflow within the requested scope.

#### Scenario: A patch without a baseline

- **WHEN** the user supplies a patch without the original source
- **THEN** identify the patch as the scope and flag any attribution that cannot be checked

#### Scenario: A full audit of a diff

- **WHEN** the user requests full audit artifacts for two revisions
- **THEN** retain the full workflow and label the results as partial repository coverage

### Requirement: Explain cost and obtain consent

Before expensive work, security audit SHALL state scope, estimated agent calls, budget and capability limits. It SHALL obtain approval for any unapproved costly work and separate permission for any otherwise permitted external transfer. It SHALL respect the requested model and effort.

#### Scenario: Unavailable independent review

- **WHEN** the requested reviewer cannot run and independent verification is required
- **THEN** disclose incomplete verification without silently substituting a reviewer

### Requirement: Report review outcomes and unresolved checks

Security audit SHALL distinguish invalid evidence, incomplete work, confirmed findings, unresolved checks and a pass within scope. It SHALL preserve existing artifact formats and group unresolved items by the check and owner needed to resolve them.

#### Scenario: Invalid output

- **WHEN** a required report fails validation
- **THEN** flag the output as invalid and withhold a pass even if the report contains no findings

#### Scenario: Shared owner check

- **WHEN** several leads need the same owner confirmation
- **THEN** describe that check once, retain every lead and withhold a pass pending resolution
