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
