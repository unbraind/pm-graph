# Changelog

## 2027.1.2 - 2027-01-02

### Fixed

- Name pm 2026.11.23 as the oldest supported version ([pm-graph-minimum-pm](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-minimum-pm.toon))
- pm graph-export export takes --output only with an equals sign and hides its options ([pm-graph-exporter-options](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-exporter-options.toon))

### Dependencies

- Bump pm-brand ([#317](https://github.com/unbraind/pm-graph/pull/317))

## 2027.1.1 - 2027-01-01

### Fixed

- An export with --edges deps still draws facet nodes that have no edge ([pm-graph-deps-without-facets](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-deps-without-facets.toon))
- The graph exporter ignores its file argument and an empty NEO4J_USER hides NEO4J_USERNAME ([pm-graph-export-file-argument](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-export-file-argument.toon))

### Other

- Make the README runnable from a fresh project ([pm-graph-readme-walk](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-readme-walk.toon))
- Keep the coverage gate test green on Node 26.15.1 ([pm-graph-node-26-15-1](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-node-26-15-1.toon))

### Dependencies

- Bump jscpd ([#310](https://github.com/unbraind/pm-graph/pull/310))
- Bump pm-brand ([#309](https://github.com/unbraind/pm-graph/pull/309))

## 2026.12.31 - 2026-12-31

### Dependencies

- Bump pm-brand ([#306](https://github.com/unbraind/pm-graph/pull/306))
- Bump minimatch from 11.0.10 to 11.0.31 ([#305](https://github.com/unbraind/pm-graph/pull/305))

## 2026.12.30 - 2026-12-30

### Fixed

- Run the Bun gate of CI Deep at quick depth ([pm-graph-quick-bun-gate](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-quick-bun-gate.toon))
- Work with pm 2026.12.29 ([pm-graph-pm-2026-12-29](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-pm-2026-12-29.toon))
- Finished work in a status of the project's own counts as open ([pm-graph-own-finished-status](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-own-finished-status.toon))
- The help of twelve graph commands names no option ([pm-graph-command-options](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-command-options.toon))

### Dependencies

- Bump pm-brand ([#302](https://github.com/unbraind/pm-graph/pull/302))

## 2026.12.29 - 2026-12-29

### Fixed

- Graph commands leave out items whose type another pm package registered ([pm-graph-package-types](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-package-types.toon))

### Other

- Adopt pm-cli 2026.11.23 host-aligned SDK behaviour ([pm-graph-sdk-1122](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-sdk-1122.toon)) (recorded late, declared release v2026.11.26)
- Close delivered pm items and reserve in progress for active work (2026-10-24) ([pm-graph-2u21](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-2u21.toon)) (recorded late, declared release v2026.10.25)
- Use the unbrained commit identity ([pm-graph-identity-unbrained](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-identity-unbrained.toon)) (recorded late, declared release v2026.11.20)

### Dependencies

- Bump unbraind/pm-ops/.github/workflows/daily-release.yml ([#294](https://github.com/unbraind/pm-graph/pull/294))
- Bump the pm-toolchain group with 4 updates ([#295](https://github.com/unbraind/pm-graph/pull/295))
- Bump the pm-github-workflows group with 2 updates ([#293](https://github.com/unbraind/pm-graph/pull/293))

## 2026.12.28 - 2026-12-28

### Other

- Tell pm which options a command needs ([pm-graph-needed-options](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-needed-options.toon))

## 2026.12.27 - 2026-12-27

### Fixed

- Related items and a waiting epic are reported as a dependency cycle ([pm-graph-order-relations](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-order-relations.toon))

## 2026.12.26 - 2026-12-26

### Dependencies

- Bump the pm-toolchain group with 2 updates ([#287](https://github.com/unbraind/pm-graph/pull/287))

## 2026.12.25 - 2026-12-25

### Dependencies

- Bump the pm-toolchain group with 2 updates ([#285](https://github.com/unbraind/pm-graph/pull/285))

## 2026.12.24 - 2026-12-24

### Dependencies

- Bump pm-changelog ([#283](https://github.com/unbraind/pm-graph/pull/283))
- Bump the dependencies group across 1 directory with 2 updates ([#277](https://github.com/unbraind/pm-graph/pull/277))

## 2026.12.23 - 2026-12-23

### Other

- Move the release caller to the newest pm-ops daily-release pin ([pm-graph-release-caller-contract](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-release-caller-contract.toon))

### Dependencies

- Bump the pm-toolchain group with 3 updates ([#281](https://github.com/unbraind/pm-graph/pull/281))
- Bump the codeql-action group across 1 directory with 2 updates ([#240](https://github.com/unbraind/pm-graph/pull/240))

## 2026.12.22 - 2026-12-22

### Dependencies

- Bump the pm-github-workflows group across 1 directory with 2 updates ([#241](https://github.com/unbraind/pm-graph/pull/241))

## 2026.12.21 - 2026-12-21

### Dependencies

- Bump the pm-toolchain group with 4 updates ([#276](https://github.com/unbraind/pm-graph/pull/276))

## 2026.12.19 - 2026-12-19

### Dependencies

- Bump @babel/eslint-parser ([#274](https://github.com/unbraind/pm-graph/pull/274))
- Bump the pm-toolchain group with 3 updates ([#273](https://github.com/unbraind/pm-graph/pull/273))

## 2026.12.18 - 2026-12-18

### Dependencies

- Bump pm-ops ([#271](https://github.com/unbraind/pm-graph/pull/271))

## 2026.12.17 - 2026-12-17

### Dependencies

- Bump the pm-toolchain group with 2 updates ([#269](https://github.com/unbraind/pm-graph/pull/269))

## 2026.12.16 - 2026-12-16

### Other

- Restore the published release changelog sections ([pm-graph-bbpu](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-bbpu.toon))

### Dependencies

- Bump eslint ([#267](https://github.com/unbraind/pm-graph/pull/267))
- Bump the pm-toolchain group with 3 updates ([#266](https://github.com/unbraind/pm-graph/pull/266))

## 2026.12.15 - 2026-12-15

No changes.

## 2026.12.14 - 2026-12-14

### Dependencies

- Bump the dependencies group across 1 directory with 3 updates ([#261](https://github.com/unbraind/pm-graph/pull/261))
- Bump the pm-toolchain group with 4 updates ([#260](https://github.com/unbraind/pm-graph/pull/260))

## 2026.12.12 - 2026-12-12

### Dependencies

- Bump the pm-toolchain group with 2 updates ([#258](https://github.com/unbraind/pm-graph/pull/258))
- Bump the pm-toolchain group across 1 directory with 3 updates ([#254](https://github.com/unbraind/pm-graph/pull/254))

## 2026.12.11 - 2026-12-11

### Other

- Use pm-ops' shared changelog date verifier export ([pm-graph-shared-changelog-date](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-shared-changelog-date.toon))

## 2026.12.10 - 2026-12-10

No changes.

## 2026.12.8 - 2026-12-08

### Dependencies

- Bump minimatch from 11.0.9 to 11.0.10 ([#250](https://github.com/unbraind/pm-graph/pull/250))
- Bump the dependencies group across 1 directory with 2 updates ([#249](https://github.com/unbraind/pm-graph/pull/249))
- Bump tar and @unbrained/pm-cli ([#247](https://github.com/unbraind/pm-graph/pull/247))

## 2026.12.1 - 2026-12-01

### Dependencies

- Bump cross-spawn from 7.0.6 to 7.1.2 ([#244](https://github.com/unbraind/pm-graph/pull/244))
- Bump the dependencies group with 2 updates ([#239](https://github.com/unbraind/pm-graph/pull/239))
- Bump unbraind/pm-ops/.github/workflows/daily-release.yml from 2026.11.22 to 2026.11.27 ([#242](https://github.com/unbraind/pm-graph/pull/242))

## 2026.11.28 - 2026-11-28

### Dependencies

- Bump @unbrained/pm-cli from 2026.11.23 to 2026.11.24 in the pm-toolchain group ([#236](https://github.com/unbraind/pm-graph/pull/236))

## 2026.11.26 - 2026-11-26

### Dependencies

- Bump unbraind/pm-ops/.github/workflows/daily-release.yml from 2026.11.19 to 2026.11.22 ([#234](https://github.com/unbraind/pm-graph/pull/234))
- Bump unbraind/pm-ops/.github/workflows/daily-release.yml ([#230](https://github.com/unbraind/pm-graph/pull/230))
- Bump unbraind/pm-github/.github/workflows/pm-github-closeout.yml ([#228](https://github.com/unbraind/pm-graph/pull/228))
- Bump unbraind/pm-github/.github/workflows/pm-github-sync.yml ([#229](https://github.com/unbraind/pm-graph/pull/229))
- Bump the codeql-action group with 2 updates ([#227](https://github.com/unbraind/pm-graph/pull/227))

## 2026.11.20 - 2026-11-20

### Other

- Adopt the released reusable Daily Release caller ([pm-graph-release-caller-rollout](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-release-caller-rollout.toon))
- Adopt pm-cli option contract and current pm-toolchain ([pm-graph-option-contract-1114](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-option-contract-1114.toon))
- Replace residual extension test host with the public SDK harness ([pm-graph-sdk-extension-harness](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-sdk-extension-harness.toon))

### Dependencies

- Bump the dependencies group across 1 directory with 3 updates ([#223](https://github.com/unbraind/pm-graph/pull/223))

## 2026.11.15 - 2026-11-15

### Dependencies

- Bump unbraind/pm-github/.github/workflows/pm-github-closeout.yml ([#203](https://github.com/unbraind/pm-graph/pull/203))
- Bump unbraind/pm-github/.github/workflows/pm-github-sync.yml ([#202](https://github.com/unbraind/pm-graph/pull/202))

## 2026.11.12 - 2026-11-12

### Dependencies

- Bump jscpd ([#209](https://github.com/unbraind/pm-graph/pull/209))
- Bump the pm-toolchain group across 1 directory with 2 updates ([#206](https://github.com/unbraind/pm-graph/pull/206))

## 2026.11.10 - 2026-11-10

### Dependencies

- Bump the pm-toolchain group with 3 updates ([#204](https://github.com/unbraind/pm-graph/pull/204))
- Bump the codeql-action group with 2 updates ([#201](https://github.com/unbraind/pm-graph/pull/201))
- Bump the pm-toolchain group with 2 updates ([#200](https://github.com/unbraind/pm-graph/pull/200))
- Bump @unbrained/pm-cli ([#198](https://github.com/unbraind/pm-graph/pull/198))
- Bump @unbrained/pm-cli ([#197](https://github.com/unbraind/pm-graph/pull/197))
- Bump the pm-toolchain group with 3 updates ([#196](https://github.com/unbraind/pm-graph/pull/196))
- Bump unbraind/pm-github/.github/workflows/pm-github-sync.yml from 2026.10.23 to 2026.10.30 ([#190](https://github.com/unbraind/pm-graph/pull/190))
- Bump the dependencies group across 1 directory with 3 updates ([#193](https://github.com/unbraind/pm-graph/pull/193))
- Bump the pm-toolchain group with 3 updates ([#192](https://github.com/unbraind/pm-graph/pull/192))
- Bump unbraind/pm-github/.github/workflows/pm-github-closeout.yml ([#191](https://github.com/unbraind/pm-graph/pull/191))

## 2026.10.31 - 2026-10-31

### Added

- Explain relationship paths with minimum declared evidence cost ([pm-graph-evidence-cost-paths](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-evidence-cost-paths.toon))

### Fixed

- Restore main CI after evidence-path coverage falls below the exact floor ([pm-graph-main-ci-coverage](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-main-ci-coverage.toon))

### Other

- Align the Dependabot sync caller with its pinned workflow release ([pm-graph-a8qp](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-a8qp.toon))

### Dependencies

- Bump the pm-toolchain group with 3 updates ([#186](https://github.com/unbraind/pm-graph/pull/186))
- Bump the pm-toolchain group with 3 updates ([#184](https://github.com/unbraind/pm-graph/pull/184))
- Bump unbraind/pm-github/.github/workflows/pm-github-sync.yml from 2026.10.16 to 2026.10.23 ([#173](https://github.com/unbraind/pm-graph/pull/173))
- Bump the pm-toolchain group with 3 updates ([#181](https://github.com/unbraind/pm-graph/pull/181))

## 2026.10.28 - 2026-10-28

### Added

- Refresh projections from mutation events with sparse work receipts ([pm-graph-event-sparse](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-event-sparse.toon))
- Collapse equivalent graph nodes while preserving boundary explanations ([pm-graph-cif6](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-cif6.toon))

### Other

- Stop Hound from linting generated dist/ output ([pm-graph-hound-generated-dist](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-hound-generated-dist.toon))

### Dependencies

- Bump the pm-toolchain group with 3 updates ([#179](https://github.com/unbraind/pm-graph/pull/179))
- Bump the pm-toolchain group with 3 updates ([#170](https://github.com/unbraind/pm-graph/pull/170))
- Bump the codeql-action group across 1 directory with 2 updates ([#171](https://github.com/unbraind/pm-graph/pull/171))
- Bump unbraind/pm-github/.github/workflows/pm-github-closeout.yml ([#172](https://github.com/unbraind/pm-graph/pull/172))

## 2026.10.26 - 2026-10-26

### Other

- Point the npm homepage at the package catalog and link the author ([pm-graph-yx81](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-yx81.toon))

## 2026.10.25 - 2026-10-25

### Added

- Project consented workspaces into a qualified read-only graph ([pm-graph-projection](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-projection.toon))

### Other

- Preserve host refusal recovery and normalize blocker-cut budget flags ([pm-graph-sdk-host-flags](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-sdk-host-flags.toon))
- Reconcile stale in-progress tracker records (2026-10-23) ([pm-graph-reconcile-1023](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-reconcile-1023.toon))

## 2026.10.24 - 2026-10-24

### Added

- Enumerate minimal blocker frontiers for a goal with bounded completeness receipts ([pm-graph-8z44](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-8z44.toon))
- Compare snapshot graph impact for resuming agents ([pm-graph-snapshot-impact](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-snapshot-impact.toon))

### Other

- Correct review evidence in tracker reconciliation PR 155 ([pm-graph-review155](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-review155.toon))

### Dependencies

- Bump jscpd ([#160](https://github.com/unbraind/pm-graph/pull/160))
- Bump the pm-toolchain group across 1 directory with 3 updates ([#153](https://github.com/unbraind/pm-graph/pull/153))

## 2026.10.23 - 2026-10-23

### Changed

- Adopt pm-github 2026.10.16: default-branch-safe gated sync and daily gated closeout PRs ([pm-graph-mupl](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-mupl.toon))
- Enable the gated GitHub issue sync and drop the braces chain ([pm-graph-maint1014](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-maint1014.toon))

### Fixed

- A release run bumped and committed a new version every night while publishing was impossible, because the only externally-failable step runs last ([pm-graph-wos1](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-wos1.toon))
- Fix release publish ordering ahead of protected main push ([pm-graph-ihhe](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-ihhe.toon))
- Refresh managed pm-github extension for project-local PM CLI 2026.9.27 ([pm-graph-ipvn](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-ipvn.toon))
- Graph export uses quadratic item and edge scans on large trackers ([pm-graph-3a1p](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-3a1p.toon))
- Remove vulnerable braces dependency from certification toolchain ([pm-graph-g8uc](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-g8uc.toon))
- The publish-attestation gate misses a publish routed through an unquoted shell variable ([pm-graph-ifqz](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-ifqz.toon))
- The changelog gate stamps an untagged version with the current date, so its verdict flips every midnight with no commit ([pm-graph-4glq](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-4glq.toon))
- The release job authenticated with a stored npm token that expired, so publishing stopped while every other gate stayed green ([pm-graph-ybzl](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-ybzl.toon))

### Other

- Cover the output_format decline contract with real SDK harness tests instead of a registration-only assertion ([pm-graph-vgj0](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-vgj0.toon))
- Render package visuals with build-time Triplicate tokens ([pm-graph-triplicate](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-triplicate.toon))
- Certify pm-graph on PM CLI/SDK 2026.10.4 and consolidate pending dependency updates ([pm-graph-lcmc](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-lcmc.toon))

### Closed

- Closed: Committed CHANGELOG.md drifts from deterministic regeneration after the pm-graph-3svp type classification change, breaking changelog:check on every PR ([pm-graph-brgk](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-brgk.toon))

## 2026.10.20 - 2026-10-20

### Dependencies

- Bump the codeql-action group with 2 updates ([#150](https://github.com/unbraind/pm-graph/pull/150))
- Bump the pm-toolchain group across 1 directory with 3 updates ([#148](https://github.com/unbraind/pm-graph/pull/148))
- Bump eslint ([#149](https://github.com/unbraind/pm-graph/pull/149))

## 2026.10.18 - 2026-10-18

No changes.

## 2026.10.17 - 2026-10-17

### Dependencies

- Bump pm-changelog ([#143](https://github.com/unbraind/pm-graph/pull/143))

## 2026.10.16 - 2026-10-16

### Dependencies

- Bump pm-changelog ([#139](https://github.com/unbraind/pm-graph/pull/139))

## 2026.10.14 - 2026-10-14

### Added

- Adopt SDK read_output contracts on pm-graph read commands ([pm-graph-by2t](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-by2t.toon))

### Dependencies

- Bump the codeql-action group with 2 updates ([#135](https://github.com/unbraind/pm-graph/pull/135))
- Bump the dependencies group across 1 directory with 3 updates ([#134](https://github.com/unbraind/pm-graph/pull/134))
- Bump @unbrained/pm-cli ([#133](https://github.com/unbraind/pm-graph/pull/133))

## 2026.10.10 - 2026-10-10

### Dependencies

- Bump the pm-toolchain group with 3 updates ([#130](https://github.com/unbraind/pm-graph/pull/130))

## 2026.10.9 - 2026-10-09

### Dependencies

- Bump the pm-toolchain group with 2 updates ([#128](https://github.com/unbraind/pm-graph/pull/128))

## 2026.10.5 - 2026-10-05

### Other

- Auto-merge green Dependabot updates and group the pm toolchain into one daily PR ([pm-graph-088p](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-088p.toon))

### Dependencies

- Bump @babel/eslint-parser ([#126](https://github.com/unbraind/pm-graph/pull/126))

## 2026.10.4 - 2026-10-04

No changes.

## 2026.9.26 - 2026-09-26

### Fixed

- A publish that npm accepts late is reported as failed and the GitHub Release is skipped on bun mirror lag ([pm-graph-1k7d](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-1k7d.toon))

### Other

- Certify pm CLI 2026.9.23 and adopt the guarded pm-ops merge-driver launcher ([pm-graph-at6i](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-at6i.toon))

## 2026.9.23 - 2026-09-23

### Dependencies

- Bump @types/node from 26.5.1 to 26.6.2 ([#107](https://github.com/unbraind/pm-graph/pull/107))
- Bump pm-ops from 2026.9.13 to 2026.9.18 ([#108](https://github.com/unbraind/pm-graph/pull/108))
- Bump pm-changelog from 2026.9.16 to 2026.9.18 ([#109](https://github.com/unbraind/pm-graph/pull/109))
- Bump the codeql-action group with 2 updates ([#111](https://github.com/unbraind/pm-graph/pull/111))

## 2026.9.19 - 2026-09-19

No changes.

## 2026.9.18 - 2026-09-18

### Other

- Certify pm CLI 2026.9.17 ([pm-graph-zfdw](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-zfdw.toon))

### Dependencies

- Bump pm-changelog from 2026.9.6 to 2026.9.13 ([#100](https://github.com/unbraind/pm-graph/pull/100))
- Bump @types/node from 26.5.0 to 26.5.1 ([#101](https://github.com/unbraind/pm-graph/pull/101))
- Bump the codeql-action group with 2 updates ([#102](https://github.com/unbraind/pm-graph/pull/102))

## 2026.9.13 - 2026-09-13

### Other

- Certify pm CLI 2026.9.12 and the pm-ops 2026.9.11 auditor ([pm-graph-bwlv](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-bwlv.toon))

## 2026.9.11 - 2026-09-11

### Other

- Certify pm CLI 2026.9.10 and pick up the canonical auditor fixes the lockfile was holding back ([pm-graph-upz4](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-upz4.toon))

## 2026.9.9 - 2026-09-09

No changes.

## 2026.9.8 - 2026-09-08

### Security

- Consume the canonical attestation gate instead of carrying a copy of it ([pm-graph-qg2n](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-qg2n.toon))

### Other

- Harden the attestation consumer suite to match the rest of the converged fleet ([pm-graph-53r2](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-53r2.toon))

## 2026.9.1 - 2026-09-01

### Fixed

- This repository has never produced a static analysis, because it runs no CodeQL workflow ([pm-graph-ke7d](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-ke7d.toon))
- Group codeql-action bumps into one pull request to end the split-PR deadlock ([pm-graph-2fft](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-2fft.toon))

### Dependencies

- Bump pm-ops from 2026.8.17 to 2026.8.28 ([#86](https://github.com/unbraind/pm-graph/pull/86))
- Bump @types/node from 26.2.0 to 26.4.0 ([#85](https://github.com/unbraind/pm-graph/pull/85))

## 2026.8.31 - 2026-08-31

### Closed

- Closed: Pin pm-changelog 2026.8.30 before the next release ([pm-graph-g0em](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-g0em.toon))
- Closed: Regenerate the changelog after the release tag was created ([pm-graph-7la7](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-7la7.toon))

## 2026.8.29 - 2026-08-29

### Fixed

- Unblock PR 70 suffixed CalVer changelog gate ([pm-graph-gjpd](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-gjpd.toon))
- Close PR 79 scalar escape review findings ([pm-graph-ewxc](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-ewxc.toon))
- A failed provenance publish silently falls back to an unattested one ([pm-graph-1fe4](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-1fe4.toon))

### Other

- Pilot pm-github issue sync for pm-graph ([pm-graph-7gv0](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-7gv0.toon))

## 2026.8.28 - 2026-08-28

### Other

- Drop inert pm manifest key and guard the closed manifest vocabulary ([pm-graph-g2fs](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-g2fs.toon))
- Realign changelog branch with main after xc7g release-note rewrite ([pm-graph-1lzu](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-1lzu.toon))

### Closed

- Closed: The identity gate deadlocks the one remediation its own failure message prescribes ([pm-graph-m8f9](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-m8f9.toon))
- Closed: Remove private identities and host-specific paths from reachable Git history ([pm-graph-xc7g](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-xc7g.toon))

### Dependencies

- Bump pm-ops from 2026.8.10 to 2026.8.17
- Bump pm-changelog from 2026.8.12 to 2026.8.17 ([#72](https://github.com/unbraind/pm-graph/pull/72))
- Bump pm-ops from 2026.8.8 to 2026.8.10 ([#65](https://github.com/unbraind/pm-graph/pull/65))

## 2026.8.17 - 2026-08-17

### Fixed

- The pm CLI compatibility floor was declared only in peerDependencies, which only npm enforces, and not in manifest.json pm_min_version, which is the field the CLI enforces ([pm-graph-wg5g](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-wg5g.toon))

## 2026.8.10 - 2026-08-10

### Fixed

- Propagate the docstring gate entry guard fix ([pm-graph-r8nz](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-r8nz.toon))

### Other

- Adopt the mandatory docstring gate ([pm-graph-k5ao](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-k5ao.toon))

## 2026.8.8 - 2026-08-08

### Other

- Adopt pm CLI and SDK 2026.8.7 with a covered TypeScript merge-driver lifecycle ([pm-graph-jrc0](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-jrc0.toon))

## 2026.8.7 - 2026-08-07

### Fixed

- Reconcile PR with same-day release before changelog CI ([pm-graph-y2ax](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-y2ax.toon))

### Other

- Gate CI on strict tracked pm project health ([pm-graph-9qk5](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-9qk5.toon))

## 2026.8.6 - 2026-08-06

### Fixed

- id-resolution test can fail in its own setup when three random ids share a prefix ([pm-graph-of5p](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-of5p.toon))

## 2026.8.4 - 2026-08-04

### Fixed

- Fix runGraph projected result narrowing and bump pm-cli to 2026.8.3 ([pm-graph-l9df](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-l9df.toon))

### Other

- Resolve pm-changelog to the release that derives release dates in UTC ([pm-graph-9gtz](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-9gtz.toon))

### Dependencies

- Bump @types/node from 26.1.1 to 26.1.2 ([#52](https://github.com/unbraind/pm-graph/pull/52))

## 2026.7.31 - 2026-07-31

### Fixed

- Release commits discard the rebuilt dist, so the git-install path serves the previous version ([pm-graph-v6yt](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-v6yt.toon))

## 2026.7.30 - 2026-07-30

### Added

- Replace the list-all shell-outs with the in-process SDK item reader ([pm-graph-v7k3](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-v7k3.toon))
- Run the test suite against TypeScript sources behind an uncheatable coverage gate ([pm-graph-5cu7](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-5cu7.toon))

### Other

- Raise the pm-graph engine from 63% line coverage toward the 100% mandate ([pm-graph-xnbt](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-xnbt.toon))
- Adopt pm-cli 2026.7.29 ([pm-graph-jh4d](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-jh4d.toon))

### Closed

- Closed: pm-graph status help documents the version field with a stale literal, and the release version-bump regex targets that string instead of the real declaration ([pm-graph-b3sw](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-b3sw.toon))

## 2026.7.28 - 2026-07-28

### Other

- Adopt pm-cli 2026.7.28 ([pm-graph-gh22](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-gh22.toon))
- Adopt pm-cli 2026.7.27 dependency ranges ([pm-graph-gzw9](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-gzw9.toon))

### Dependencies

- Bump pm-changelog from 2026.7.24 to 2026.7.27 ([#40](https://github.com/unbraind/pm-graph/pull/40))

## 2026.7.27 - 2026-07-27

### Added

- Adopt sdk/graph engine and drop the pm graph shell-out ([pm-graph-ow1z](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-ow1z.toon))

## 2026.7.26 - 2026-07-26

### Other

- Enable governance duplicate-detection advisory mode and adopt pm-cli 2026.7.25 ([pm-graph-asgr](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-asgr.toon))

## 2026.7.25 - 2026-07-25

### Other

- Adopt --respect-item-release in changelog scripts and bump pm-changelog to 2026.7.24 ([pm-graph-cvd3](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-cvd3.toon))

## 2026.7.24 - 2026-07-24

### Added

- Enhance pm-graph impact to use canonical registry-aware pm graph engine with graceful fallback and diagram rendering ([pm-graph-bfal](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-bfal.toon))

## 2026.7.23 - 2026-07-23

### Other

- Adopt pm field-aware merge driver for multi-agent branch-merge safety ([pm-graph-tjqb](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-tjqb.toon))

### Closed

- Closed: Recommend pm merge reconcile (2026.7.22) over raw history-repair in Multi-agent merge safety docs ([pm-graph-10e8](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-10e8.toon))

## 2026.7.22 - 2026-07-22

No changes.

## 2026.7.21 - 2026-07-21

### Dependencies

- Bump pm-changelog from 2026.7.12 to 2026.7.18 ([#29](https://github.com/unbraind/pm-graph/pull/29))
- Bump @unbrained/pm-cli from 2026.7.13 to 2026.7.20 ([#28](https://github.com/unbraind/pm-graph/pull/28))
- Bump actions/setup-node from 6 to 7 ([#27](https://github.com/unbraind/pm-graph/pull/27))

## 2026.7.19 - 2026-07-19

No changes.

## 2026.7.18 - 2026-07-18

### Added

- Canonical pm pm-graph export gains shaping flags (--output/--edges/--root/--depth/--filter/--include-closed) ([pm-graph-83ev](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-83ev.toon))

### Closed

- Closed: Analytics and sync ignore ctx.pm_root: tracker_not_initialized under custom --pm-path ([pm-graph-swfx](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-swfx.toon))
- Closed: Exporter adapter 'graph' collides with new core pm graph command group (pm-cli 2026.7.18) ([pm-graph-3svp](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-3svp.toon))

## 2026.7.15 - 2026-07-15

### Fixed

- Classify missing optional Neo4j configuration as an expected CLI error ([pm-graph-4hs4](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-4hs4.toon))

## 2026.7.14-1 - 2026-07-14

### Closed

- Closed: pm-graph export --format json emits TOON; neighbors/query reject positional args at contract layer ([pm-graph-1fr9](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/issues/pm-graph-1fr9.toon))

## 2026.7.14 - 2026-07-14

### Dependencies

- Bump pm-changelog from 2026.7.10 to 2026.7.12 ([#22](https://github.com/unbraind/pm-graph/pull/22))
- Bump @unbrained/pm-cli from 2026.7.10 to 2026.7.13 ([#23](https://github.com/unbraind/pm-graph/pull/23))

## 2026.7.11 - 2026-07-11

### Dependencies

- Bump actions/checkout from 6 to 7

## 2026.7.10-1 - 2026-07-10

### Added

- Full pm ecosystem production pass for pm-graph ([pm-graph-dhzp](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-dhzp.toon))
- Hands-on functional test pass 2026-05-29 (real data) ([pm-graph-n0nt](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-n0nt.toon))

### Fixed

- Fix node filter dedup and application, update version constant ([pm-graph-4mil](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-4mil.toon))
- Adversarial review pass 2026-07-10 ([pm-graph-3mny](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-3mny.toon))

### Other

- Production-readiness audit 2026-05-29 ([pm-graph-fq9w](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-fq9w.toon))
- Full-cycle hardening wave: pm-graph ([pm-graph-4yd1](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-4yd1.toon))
- Harden release bun-verify so registry-mirror lag cannot block the GitHub release ([pm-graph-avy6](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-avy6.toon))

## 2026.7.10 - 2026-07-10

### Other

- Ecosystem release readiness pass 2026-07-06 ([pm-graph-qqsg](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-qqsg.toon))

## 2026.7.7 - 2026-07-07

No changes.

## 2026.7.6 - 2026-07-06

### Fixed

- Fix release CI ordering (publish-before-tag) ([pm-graph-cb1l](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-cb1l.toon))

### Other

- Align Node engine with pm CLI runtime ([pm-graph-yrkr](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-yrkr.toon))
- Regenerate CHANGELOG after pm close item ([pm-graph-ozh8](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-ozh8.toon))

## 2026.6.14 - 2026-06-14

No changes.

## 2026.6.13 - 2026-06-13

No changes.

## 2026.6.10-1 - 2026-06-10

No changes.

## 2026.6.10 - 2026-06-09

No changes.

## 2026.6.9-1 - 2026-06-09

### Added

- Add --format mermaid/graphml to graph cycles and critical-path ([pm-graph-jqiv](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-jqiv.toon))

## 2026.6.9 - 2026-06-09

No changes.

## 2026.6.7 - 2026-06-07

### Added

- Report bottleneck connectors in graph analytics ([pm-graph-zod7](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-zod7.toon))

### Other

- Harden release readiness checks ([pm-graph-uj77](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-uj77.toon))
- Align package dependencies to pm CLI/SDK 2026.6.6 ([pm-graph-bnsw](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/chores/pm-graph-bnsw.toon))

## 2026.6.4 - 2026-06-04

### Added

- Add topo-sort, impact, and dependency-depth analytics ([pm-graph-r5yz](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-r5yz.toon))

## 2026.6.2-1 - 2026-06-02

### Added

- Unit tests for analytics + new renderers ([pm-graph-f9c3](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-f9c3.toon))
- graph exporter: add graphml + plantuml formats ([pm-graph-79f2](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-79f2.toon))
- Deepen pm-graph with offline analytics + new export formats ([pm-graph-1dpk](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-1dpk.toon))

### Other

- Decision: analytics operate on STRUCTURAL edges only ([pm-graph-89nw](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-89nw.toon))
- pm-graph critical-path: longest blocking chain ([pm-graph-f1k9](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-f1k9.toon))
- pm-graph path: shortest dependency path (BFS) ([pm-graph-vtlu](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-vtlu.toon))
- pm-graph cycles: detect dependency cycles, CI exit code ([pm-graph-h0xs](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-h0xs.toon))
- pm-graph analyze: offline graph-health report ([pm-graph-d9tz](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-d9tz.toon))

## 2026.6.2 - 2026-06-02

### Added

- Add multi-format graph exporter (pm graph export): cypher, mermaid, dot, json-graph ([pm-graph-xii9](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/features/pm-graph-xii9.toon))

## 2026.5.31 - 2026-05-31

No changes.

## 2026.5.30 - 2026-05-30

### Other

- Production-readiness audit 2026-05-28 ([pm-graph-41bm](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-41bm.toon))

## 2026.5.28 - 2026-05-28

### Added

- Add publish retry + provenance fallback to release workflow ([pm-graph-e0at](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-e0at.toon))

## 2026.5.27 - 2026-05-27

### Added

- Add bun-install verification to release workflow ([pm-graph-e063](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-e063.toon))

## 2026.5.26 - 2026-05-26

### Fixed

- ci: fix release workflow step ordering ([pm-graph-f03m](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-f03m.toon))

### Other

- Release readiness hardening for pm-graph ([pm-graph-fnu1](https://github.com/unbraind/pm-graph/blob/main/.agents/pm/tasks/pm-graph-fnu1.toon))
