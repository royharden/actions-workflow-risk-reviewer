# Validation scope

See the [operating guide and measured results](../README.md). Offline TypeScript checks, tests, the production build, fixture manifest, PR CLI, and deterministic evaluation ran locally. The PR coverage command reads the frozen workflow labels in memory. It leaves the separate browser report untouched.

## Remaining checks

- Browser interaction, storage fallback, auth isolation, email recovery and database policies require dedicated validation. No live database or edge deployment was exercised.
- No remote comment adapter, identity provider or durable approval store is provided. Local synthetic review cannot establish remote posting safety.
- External scanner comparisons, CI dispatch, dependency advisory coverage and repository-wide analysis remain unverified. See [CI](CI.md) and [external baselines](BASELINES.md).
- Model explanations in the offline workbench are examples. No provider calls, live prices, provider latency, or model quality measurements were collected.
- The labelled step-output misses in d17 and h22 are covered by the manual-review checks in [pr-coverage](../scripts/pr-coverage.ts). Caller input origin, dynamic runner labels and malformed YAML have [separate regressions](../tests/core/coverage.test.ts). These holds do not establish data flow or eliminate false negatives.
