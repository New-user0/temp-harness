# Evidence review and mapping decisions

## Basis for the first draft

I reviewed all five Markdown files in orbit-intake.zip. The SIT capture dated 17 December 2026 has 105 labels, including 10 zero-count labels, 99 relationship types and 136 label-to-label patterns. The profile selects 33 labels, 153 property entries and 61 directed patterns from the capture. The full approved candidate list is in profiles/local/config/mcp.json under mcpServers.neo4j.graph. This is a limited discovery profile. It does not grant access.

| Material | How to use it |
| --- | --- |
| intake.md, sections 1 to 5 | Business scope, priority questions, job direction checks, source preferences, proposed exclusions and 17 evaluation cases. |
| neo4j-get-schema.md | Captured SIT names, counts, property spelling and edge directions. A schema observation says nothing about a specific current incident. |
| neo4j-schema-from-confluence.md | Proposed model. Its note about missing live schema is superseded by the separate capture. |
| diva-system-design-solution-architecture.md | Business definitions, semantic authority, intended governance and the target workflow. Page version 163 had an automated edit. Implementation coverage must be verified independently. |
| camp-mongo-findings.md | Staging and curated source descriptions, duplicate evidence, sample questions and observed evaluation errors. |

## What the snapshot supports

- Start with the rule identifier or exact policy name, then disambiguate by environment, database, table and source. Neo4j search may be fuzzy. Match the returned fields. Similar strings are candidates.
- The small DQRule set contains 22 nodes. Column -HAS_DQ_RULE-> DQRule has 22 edges. Follow the reverse link and then incoming HAS_COLUMN to Table. Table -GENERATES_REPORT-> Report has 40 edges. This shows possible exposure. Confirm that the report actually consumes the affected column. The report label has 10 nodes and no verified tier field. The profile omits column names and identifiers until the protected-term policy is clear.
- The separate DataQualityRule set has 5,513 nodes. DataQualityRuleGroup -CONTAINS_DATA_QUALITY_RULE-> DataQualityRule has 5,513 edges. Application -HAS_DATA_QUALITY_RULE_GROUP-> DataQualityRuleGroup has seven. Application -HAS_REPORT-> Report shows association. It cannot prove that a report depends on the failed rule. Do not merge the two rule sets or transfer ownership without a verified crosswalk.
- Application -DEPENDS_ON-> Application is observed. Read the start as the consumer and confirm business direction for the specific dependency. The intake separately verifies the counterintuitive AutoSys direction. For 460 of 467 job-to-job HAS_DEPENDENT_JOB edges, the start condition referenced the end and none showed the reverse. Start depends on end. Box combinations need separate confirmation.
- Application -CURRENTLY_RUNS_ON-> Platform and ADS -HAS_TARGET_PLATFORM-> Platform answer different questions. Check Application -MAPPED_TO-> ADS before discussing authority. A source-of-record property does not establish an ADS assignment.
- For Jira use the board group and board chain. No HAS_JIRA_TICKETS edge was captured. For ServiceNow use the ticket group and its incident or change links. Confirm live state with the source.
- Team ownership can use managed_by_group when returned. supported_by_group indicates support. An accounting unit, application manager, data owner and report owner have distinct meanings. No individual names or email fields were selected. No user lists, free-text FAQ answers, raw commands, rule logic or underlying record values were selected.

## Where guidance conflicts or evidence stops

| Topic | Decision for this profile |
| --- | --- |
| Policy, Control and Runbook | These are design concepts without corresponding SIT labels here. Use policy fields on the two rule labels. Never claim a control record solely from its name. |
| Relationship names | IS_CONSUMER_OF, IS_SOR_OF, OWNS and DEPENDS_ON_JOB do not appear as relationship types. OWNS_DATABASE is a narrower observed edge. |
| FAQ | FAQ has 88 nodes. The capture contains HAS_FAQ. A decommission date still needs an approved lifecycle record or current document. The local profile returns only metadata for FAQs. |
| AutoSys SLA | AutoSysJob has group_name. The sample fields grp_name, sla_time and sla_status are absent on this label. JobExecution and AutoSysRunStatus have zero captured nodes. Obtain an approved scheduler response for run and SLA data. |
| Rule lifecycle | Rule-specific archive and enabled properties exist. A definition can be disabled or historical. Ask for accepted values and effective-date rules. |
| Staleness | No universal expiry. last_updated_ts is an update marker with unconfirmed business meaning. Keep ingestion, effective date and actual refresh separate. Surface conflicting accounts with dates and environments. |
| Legacy query examples | SanitizedTable and SORObject are absent. Validate target environment and schema before adopting a query. High-count Application-to-Application product and BAM links stay excluded. Case-variant labels stay separate. |
| Restricted metadata | Allowlisting fields only filters the response within Orbit. Approved free-form names or IDs may still contain sensitive text. Review the list against server policy. If a field is unsafe, remove it on the server and in this profile. A missing result after filtering is inconclusive. |

## Confirmations that would change answers

1. Which approved source or tag proves report Tier-1 designation, and what identifies the authoritative report across systems?
2. Is there a confirmed crosswalk between policy ID, rule IDs and the two rule labels? Which source proves violations and their impact window? A sanitized Acceldata result would help.
3. Which ownership roles, application groups and metadata fields may be displayed? Confirm protected-term masking, the Mongo collection scope and whether any stakeholder identity can be shown.
4. Which service provides live AutoSys status, SLA values and actual dataset refresh times? Supply read-only tool names, argument schemas, response fields and failure examples. Confirm Erwin direct reachability and the Jira project.
5. Which date controls validity and retirement by entity type? Confirm the high-volume application edges and box-to-job direction before expanding the mappings.

Do not include secrets, person-level records or connection strings in follow-up material.

## Checks performed

The configuration passed offline validation with the application and single-download setup. Synthetic graph responses verified both DQ traversal paths, job and application directions, field exclusions, test-label rejection and ambiguous-edge exclusion. The private fixtures supplied no internal records. The automated test suite verifies the transport, account boundaries and application behavior with local fixtures. No current source records, real model answers or live entitlements were tested. The acceptance cases remain open until executed on your approved environment.
