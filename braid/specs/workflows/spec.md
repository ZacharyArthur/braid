# Workflows

## Purpose

Keep workflow instructions grounded in the current project and make remaining uncertainty visible.

## Requirements

### Requirement: Resume from verified state

Handoff SHALL direct the next session to recheck mutable claims before relying on them. Spec apply SHALL check the effects of an interrupted task before repeating it.

#### Scenario: Interrupted submission

- **WHEN** a handoff lists a pending submission and the task is still unchecked
- **THEN** check whether it succeeded and repeat only unfinished work

### Requirement: Resolve unclear work

Wayfind SHALL tie research to the decision it informs and ask about remaining fog when no decision is ready.

#### Scenario: Only fog remains

- **WHEN** no open decision is ready and the route still has fog
- **THEN** ask a focused question that turns the uncertainty into a decision or rules it out

### Requirement: Check precise claims against source

Map SHALL verify specific definitions, callers and tests against current source.

#### Scenario: Stale caller

- **WHEN** the map names a caller that has since moved
- **THEN** report the current location from source

### Requirement: Verify rendered interactions

Design SHALL distinguish observed results from unverified checks and test keyboard focus and control names in the rendered interface when available.

#### Scenario: No browser available

- **WHEN** only source inspection is possible
- **THEN** identify the checks that still need a rendered interface

### Requirement: Portable text files

Skill SHALL instruct generated Python scripts to specify UTF-8 for text files unless the format requires another encoding.

#### Scenario: Non-ASCII input

- **WHEN** a generated Python script reads and writes a glossary
- **THEN** both operations use explicit UTF-8 regardless of system locale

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
