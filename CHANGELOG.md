## [Unreleased]

### Other Changes

- Update cites ([55e265c](https://github.com/GMOD/graph-stress-layout/commit/55e265c87e97ee20e887832464f1508f83da4778))
- Link BandageJS at GMOD/BandageJS, where the repository moved ([b4953ad](https://github.com/GMOD/graph-stress-layout/commit/b4953ad5308c30b78b998a03379697460a9e16b0))
- Format the README, which failed the format check since the cite update ([ad46514](https://github.com/GMOD/graph-stress-layout/commit/ad46514bd660bfcc737a1ec9579c064593b1b76c))
- Link the Pangenomes section of jbrowse.org's tutorials in place of a hand-picked few HPRC tutorials ([ad3acc9](https://github.com/GMOD/graph-stress-layout/commit/ad3acc90e7a7b5b265c6fef39f22044d4575d563))
- Simplify the README: placement, the stress layout and references moved to docs/how-it-works.md ([49e5427](https://github.com/GMOD/graph-stress-layout/commit/49e5427c561ae65963b3519e50ff6ee3123aad46))
- Format with the oxfmt config the GMOD graph repos share: oxfmt 0.81.0, prose wrapped at 80, imports sorted with scripts left as written ([b7f8f3b](https://github.com/GMOD/graph-stress-layout/commit/b7f8f3b571f723386fc0ffacfc6c4ead27f6a1f5))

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

