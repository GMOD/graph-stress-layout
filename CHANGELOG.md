## [2.0.2](https://github.com/GMOD/graph-stress-layout/compare/v2.0.1...v2.0.2) (2026-12-31)

### Bug Fixes

- The search for clear places ends after a set amount of work, and what is left hangs the first way it could ([9e76ac5](https://github.com/GMOD/graph-stress-layout/commit/9e76ac5f95e235d15c25298300f95da0cffa0973))

## [2.0.1](https://github.com/GMOD/graph-stress-layout/compare/v2.0.0...v2.0.1) (2026-12-31)

### Bug Fixes

- Skips from one foot take no more of the height than one does, and leave the rest to the loops ([768e97a](https://github.com/GMOD/graph-stress-layout/commit/768e97ae8e3038020117d15233dc3c8f8f32c1ac))
- A loop stands on the feet of the way through it that carries the most bases ([e7242ba](https://github.com/GMOD/graph-stress-layout/commit/e7242baa9edb70163fe22c1f22745d66f5812dc6))
- Skips are drawn in only as far as the longest loop needs to hang at its full length ([5d654f5](https://github.com/GMOD/graph-stress-layout/commit/5d654f5217e440c350cfe6e95e14826f6fdfc18d))

## [2.0.0](https://github.com/GMOD/graph-stress-layout/compare/v1.1.0...v2.0.0) (2026-12-30)

### Bug Fixes

- A loop of more bases than the backbone under it bows at least as deep as an arch over the same gap ([aa6ca26](https://github.com/GMOD/graph-stress-layout/commit/aa6ca26d1400013c87c10370e1d0979c8cec0314))
- A node is laid in no more pieces than asked for, and every wide loop bows as an arch does ([2f3465e](https://github.com/GMOD/graph-stress-layout/commit/2f3465e768e74c367e5d58e1db7086bd9fcb4d77))
- Drawn at its share, no loop comes in under an arch over its gap or its own length to scale ([8885009](https://github.com/GMOD/graph-stress-layout/commit/888500928b9a444b2a16da194f23e1944269561e))

### Documentation

- The least angle a loop's legs stand at ([b77ca84](https://github.com/GMOD/graph-stress-layout/commit/b77ca84be7febb33f29b7136deadf456bac4d5db))

### Other Changes

- Update cites ([55e265c](https://github.com/GMOD/graph-stress-layout/commit/55e265c87e97ee20e887832464f1508f83da4778))
- Link BandageJS at GMOD/BandageJS, where the repository moved ([b4953ad](https://github.com/GMOD/graph-stress-layout/commit/b4953ad5308c30b78b998a03379697460a9e16b0))
- Format the README, which failed the format check since the cite update ([ad46514](https://github.com/GMOD/graph-stress-layout/commit/ad46514bd660bfcc737a1ec9579c064593b1b76c))
- Link the Pangenomes section of jbrowse.org's tutorials in place of a hand-picked few HPRC tutorials ([ad3acc9](https://github.com/GMOD/graph-stress-layout/commit/ad3acc90e7a7b5b265c6fef39f22044d4575d563))
- Simplify the README: placement, the stress layout and references moved to docs/how-it-works.md ([49e5427](https://github.com/GMOD/graph-stress-layout/commit/49e5427c561ae65963b3519e50ff6ee3123aad46))
- Format with the oxfmt config the GMOD graph repos share: oxfmt 0.81.0, prose wrapped at 80, imports sorted with scripts left as written ([b7f8f3b](https://github.com/GMOD/graph-stress-layout/commit/b7f8f3b571f723386fc0ffacfc6c4ead27f6a1f5))
- Release notes from git-cliff, as bandage-core writes them: pnpm version prepends the version's CHANGELOG.md section, which the GitHub release carries in place of GitHub's generated notes. CHANGELOG.md is filled in for every earlier tag, and commits that touch only agent-docs are left out ([eb64970](https://github.com/GMOD/graph-stress-layout/commit/eb64970effaabbf38c015093e216a3bebe99276b))
- Drop the Unreleased section from CHANGELOG.md, which pnpm version would leave under each new release's section ([26dbdc4](https://github.com/GMOD/graph-stress-layout/commit/26dbdc4c3d6e479523f09a2e46a6423cdac6960d))
- The README links panbandage at GMOD/panbandage, where it linked cmdcolin/BandageJS ([cf46209](https://github.com/GMOD/graph-stress-layout/commit/cf46209bac9307f20c74df202e722c5686d2d07e))
- An edgeLength or minimumNodeLength of 0 laid every point out as NaN; the schedule now takes its smallest length from the lengths above 0 ([7899fb7](https://github.com/GMOD/graph-stress-layout/commit/7899fb7891ffb367ab4f3b379a80dcb2e800999b))
- A quality between two levels, such as 1.5, threw a TypeError; it now takes the nearer level ([48e496a](https://github.com/GMOD/graph-stress-layout/commit/48e496a0c902811d83d7067f70f5310422e613dd))
- Loops hang below the backbone, clear of the arches and of each other, and are as long as the same bases of it ([e5c21c6](https://github.com/GMOD/graph-stress-layout/commit/e5c21c6dbf5d3803e25f7e45a8a963920c42d34f))
- A loop standing on another keeps off the far side of it ([3a2dd3d](https://github.com/GMOD/graph-stress-layout/commit/3a2dd3d812908c284801a5506efbdec76e18e84c))
- A loop is not closed so narrow that its legs lie on each other ([4661022](https://github.com/GMOD/graph-stress-layout/commit/4661022c097dd2298b6dce3d109e3cc1b7c0a514))
- Loops near one another are weighed together, for the px they are shown at ([6215cce](https://github.com/GMOD/graph-stress-layout/commit/6215cce862c97d03087e523cf441c432aa20f179))
- Loop placement, unfinished when its builder stopped ([b3e1bbb](https://github.com/GMOD/graph-stress-layout/commit/b3e1bbbe8ecb72940470f095874845bfac19f2d6))
- A loop's legs stand 30 degrees or more off the backbone where that costs no crossing ([04a553f](https://github.com/GMOD/graph-stress-layout/commit/04a553fd1c140102fd8c3dcdabda8912b1eb36af))
- A loop keeps its nodes' own drawn length unless loopsToScale is asked for ([5236240](https://github.com/GMOD/graph-stress-layout/commit/5236240cbe08ab545468df4fcbf282af768ce150))
- Weighing loops against each other passes over the stretches out of reach ([9c1dbd6](https://github.com/GMOD/graph-stress-layout/commit/9c1dbd6851cd270bf410c021db24ba45c442d8cd))
- A second insertion stands on the backbone beside the first where a short node, drawn long, is between their feet ([3c4c355](https://github.com/GMOD/graph-stress-layout/commit/3c4c35568a26e847e924069990deda6180dab4f2))
- Whether a second insertion is at the first's foot goes by the bases between them, not by how long a short node is drawn ([5d78572](https://github.com/GMOD/graph-stress-layout/commit/5d785728dd258bee1233268a7c09d1184622f28c))

### Tests

- The cap on a node's pieces is held on a loop quick to lay ([7475141](https://github.com/GMOD/graph-stress-layout/commit/74751411c5160d113b727f154ee631f7b914f0b8))

## [1.1.0](https://github.com/GMOD/graph-stress-layout/compare/v1.0.0...v1.1.0) (2026-11-22)

### Other Changes

- Link graph-fmmm-layout ([8cb9121](https://github.com/GMOD/graph-stress-layout/commit/8cb9121968959837eefa2860faf94d6d88de3643))
- Replace Key characteristics with a usage section that names each export ([25ee3c5](https://github.com/GMOD/graph-stress-layout/commit/25ee3c5684aeb5be375aaabb665111870d06f14a))
- Lint with oxlint, format with oxfmt and typecheck with tsrs ([de97bf8](https://github.com/GMOD/graph-stress-layout/commit/de97bf867735af2892de6bff297f85fbb56c8237))
- A bar hung under a gap clears its own links too: its two links pass clear of what is drawn and cross no earlier bar's links, sliding off the gap's centre where only a slide clears them, so a deletion nested in a longer one hangs as its own detour rather than on the outer allele's link ([f71b58c](https://github.com/GMOD/graph-stress-layout/commit/f71b58c9d35dc6ef3344bc93d104f45a799cf4ca))
- A bar whose links clear nowhere takes the first place whose nodes clear and whose links cross no earlier bar's links, so an outer deletion whose inner one dropped to clear its own links hangs below it rather than across it ([6b4aae6](https://github.com/GMOD/graph-stress-layout/commit/6b4aae668c4abec59bc93c7dca20e41aa8a78438))
- A bar tests its links against the earlier bars' links that share a cell with them, after its link samples clear, and maps a slid place only when it will try it, so placement grows with the bars rather than their square, with every drawing unchanged ([1d9067c](https://github.com/GMOD/graph-stress-layout/commit/1d9067c517f34dbb4b773a27c08fc03579ea0ee9))

## [0.2.0](https://github.com/GMOD/graph-stress-layout/compare/v0.1.1...v0.2.0) (2026-10-11)

### Other Changes

- README's see-also lists the graph repos and pangenome tutorials ([2ea9a99](https://github.com/GMOD/graph-stress-layout/commit/2ea9a99192aca8fac6a3930bc946c1c6c086b985))
- See also links only where the other repo links back ([7b54800](https://github.com/GMOD/graph-stress-layout/commit/7b548006b572524f361de99abe30e4e6f7e1e4dc))
- Draw a component with a backbone by its placement alone ([e550f1e](https://github.com/GMOD/graph-stress-layout/commit/e550f1e91ef7e1a75b638986caf8e59db5e98d21))
- Drop the reference term, scan loose points in index order, and say what the engine is ([6389d50](https://github.com/GMOD/graph-stress-layout/commit/6389d505b67b060c950d680f4410855592cd1e19))
- Clear a piece beyond one lane of its anchors, and hang a short bar deeper under a wide gap ([d10468b](https://github.com/GMOD/graph-stress-layout/commit/d10468bfeb613b902939a264b16b18e2dcd080f4))
- Note the placement variants tried and declined, with their numbers ([7feea50](https://github.com/GMOD/graph-stress-layout/commit/7feea5025bd680b464f651f708e61f745d6bc07a))
- Never place a piece behind its frame ([35c0f52](https://github.com/GMOD/graph-stress-layout/commit/35c0f527e3b1f0c57ad9f99eacffe7a119de9cb7))
- Nest loops on the same feet longest first, check clearance on a coarse sample, fit length to a tolerance ([439fe5c](https://github.com/GMOD/graph-stress-layout/commit/439fe5c0d5b7925cae518aea930d0cd9fc0ee7cf))
- Let a teardrop lean up to 80 degrees ([b8c8a2c](https://github.com/GMOD/graph-stress-layout/commit/b8c8a2c2fb53ce4fbec58bc9bea6186132b062fa))

## [0.1.1](https://github.com/GMOD/graph-stress-layout/compare/...v0.1.1) (2026-10-10)

### Other Changes

- The stress layout from bandage-core, as its own MIT package ([538d288](https://github.com/GMOD/graph-stress-layout/commit/538d28837294eedf88237bfbc45edd7dc7e4e799))
- Lint, build and test on push; publish to npm on a v* tag ([b452e83](https://github.com/GMOD/graph-stress-layout/commit/b452e83cb0a640ff98c5bbb70b08fc1793bb39b7))
- Amend readme ([7e0d31b](https://github.com/GMOD/graph-stress-layout/commit/7e0d31ba8df9b4e2a762482c80a5b1b0e4f40894))

