---
description: "Session V0 event and header types recorded at orbit-v0.1.2-rc.1."
kind: persistence-release
---

# Session persistence at `orbit-v0.1.2-rc.1`

## Summary

Inspect the V0 writer's separate Assistant chunk events and optional `seedLength` field in the JSONL header.

## Table of Contents

- [Release evidence](#evidence)
- [Declaration](#declaration)
- [Structural changes](#changes)
- [Verification](#verification)
- [Dev Note](#dev-note)

-----

<a id="evidence"></a>
## Release evidence

The [Session V0 reference](../historical-formats/v0.md#evidence) identifies `orbit-v0.1.2-rc.1` and the writer in `packages/core/session/src/types.ts`. Its [schema inventory](../historical-formats/v0.schema.json) includes the physical header from `packages/session/session-persistence-jsonl/src/format.ts` and the first-party Session event declarations. The [archive index](README.md#limits) describes the limits of this comparison.

| Inventory | Count |
|---|---|
| Recorded inventory | <!-- persistence-release-inventory:start -->54 roots / 415 types<!-- persistence-release-inventory:end --> |

<a id="declaration"></a>
## Declaration

```yaml persistence-release
schemaVersion: 1
tag: orbit-v0.1.2-rc.1
previous: null
sessionFormatVersion: 0
changes:
  - root: SessionHeader
    before: null
    after: 001ed6f66d67fac9cb9594b55f13557db94174fe5d5954789bb5a2d6d5927226
  - root: JsonlHeaderLine
    before: null
    after: 63496702a393356d64638beb7939468c1ba039ba3b5492327b2fe074d6cdac93
  - root: SessionEventEnvelope
    before: null
    after: 04184edc061905410cc7e3db8d5c7cf393d739c89eb523ba8bad3831fb23ba95
  - root: event:agent-preset/selected
    before: null
    after: a10c17474eaf2ddab7095a099e0fe3d046fc18e56c3e344fc8894c05ff9ef97b
  - root: event:agent/inbox/spliced
    before: null
    after: 15cdff6391d58ea00d7e2fe113b663d5479cbb3fd1af26717ad933c770bca081
  - root: event:approval/asked
    before: null
    after: 3bfeb47b58606f4661904bc723da612782214c463d01e6d61cd6d6193d7374e1
  - root: event:approval/decided
    before: null
    after: bb1ab3d08f49a9f3b265f844cd78d5c49813062a7b34b54904b426f85d0ff6e3
  - root: event:approval/policy
    before: null
    after: 26718e15e7e395bce9642dba5bbe09b3b1a4ce2213d20d566cd9207d7fc5fb78
  - root: event:assistant/chunk
    before: null
    after: be6b0aa5cd6a279facb1c29589f92e24a0eb30d60a5869ae17acbcf6c3d12821
  - root: event:assistant/message
    before: null
    after: 6ac50e8b7feeb6a718cf502a4d32aa5430d68c01c23e6f4903db07f884b6cfe6
  - root: event:command/done
    before: null
    after: 15196447222782e773eb943c92b18316ce96b9af0f0cfddb6e57ba8274ecc5ff
  - root: event:command/run
    before: null
    after: 37184378c6439257d105c4e2022d80fc9c3a3f7c7f6ac661b00bc9f18d871006
  - root: event:compaction/end
    before: null
    after: b0127044ab31a702bddfd785d345f5abd7a70876746e895ce443afa3e60ddf2d
  - root: event:compaction/prune
    before: null
    after: 7f7fd5a6b0064f597534b29ff62ef26e786dffccf5e14f654a7d4fcea2c35f04
  - root: event:compaction/start
    before: null
    after: db874d463b0fdec77e9da1c4568f37cb70bd6596781eb93800db44fb8a116965
  - root: event:compaction/summary
    before: null
    after: 85c28ce3efec5863a9bf4b22ae57a50a03ec5337b965ee95ff77c9b9d137fa22
  - root: event:feedback/record
    before: null
    after: fb9df8180a202f3c845d5aa6a81697b2f7213f6735abc17535a55656be60a575
  - root: event:goal/change
    before: null
    after: 763c8a20af487263a0080548274f7437ef4a86e0ba8769127d1ced10a72c664d
  - root: event:hook/invoked
    before: null
    after: 8a6e1ec9e8db346b0e02f027db73c07a94f067a26d40c1aef1abd09c47ce7ba0
  - root: event:hook/result
    before: null
    after: e75916628f3f10c2d50658bd143052a46285fbf1a9a700ba54947614603d26b4
  - root: event:llm/retry
    before: null
    after: 91c397f8f870e812e1dc5ac69c2745f9f105be9dc97dadc980d19ef415a65145
  - root: event:llm/retry-started
    before: null
    after: 48e5c9861f16ac07e78cb7b5ae9dabdf7bb85c58baed5a51b4ad275050ea58e3
  - root: event:model/selection
    before: null
    after: 35203ba7ad5ef6f97d556b85df20ae98f04f09c65748cecdf8eefdb8b6405ffc
  - root: event:permission/preset
    before: null
    after: 5c45bf4c544a7211dcd8ba6ba7e5f1bc39b49e7a9df9d5cbdc8e87c22771b37b
  - root: event:plan/mode
    before: null
    after: a7cf43ce7c2a4c038feed1885cd7a00d5c6ee2d90a7e0d56b46f78a3e1ca327f
  - root: event:request/context
    before: null
    after: f6b733e38d46dde3f8ab1ade2be3362abb6642eb97982a98ee64a57ff60d0c28
  - root: event:request/header
    before: null
    after: 1de6c9c8764045ea9a1357bae6ccbbd57c19f6f337f8f25697c919c7cc9abf16
  - root: event:sandbox/mode
    before: null
    after: 516da4cdd6d2f1e5ce488e648578ca51f40e458f707b803e5b24de870e799415
  - root: event:schedule/change
    before: null
    after: 2a7f86849ae54b3398ee49661a757c4fcb59a6192b7036ee2ff514617e13fb42
  - root: event:session-log-hosted/delivery-accepted
    before: null
    after: 9c413656ca5600ea33812d43c4e7923a541cfb6ab8b5bc98e415f295f44e40da
  - root: event:session/end-seed
    before: null
    after: 669846d6f47138d4b8897717b0f08476805437a4b3195c82551b527035d90bc6
  - root: event:session/title
    before: null
    after: 1b912703e2d64f91c99c675b8f805b01076c8325b905c1218ad81ef0b24909d5
  - root: event:session/title-llm-request
    before: null
    after: 2cfb71f7819bc88a6bccbffa8b7ae5664233af6f6e1dfb068db25e2e17ddd8c7
  - root: event:step/end
    before: null
    after: e0a787e6ec76c7c94fecbc501b489164ab0293db05bc947914077ad01e674f05
  - root: event:step/start
    before: null
    after: 4513e088d43e6c68425be30451b9f961cc264fe7318ca62681c41d4d78615986
  - root: event:subagent/descriptor
    before: null
    after: b79ada42962cad0190a9d465805260567621fa3a4abd757eb31e6016b52d5ab5
  - root: event:subagent/model-selection-policy
    before: null
    after: a6567ccb2e530606b775371eb4fa31468d72084339968e8b0440a516a23b39dc
  - root: event:team/member
    before: null
    after: 31d13edbb5fe2f8b7a38056320a8a06275ee4426e0abf12d4741818beda5a9c9
  - root: event:team/message/delivered
    before: null
    after: c53bff743470c8bf11be698ced047072744ef088cce663a774b456d7a8982516
  - root: event:team/message/queued
    before: null
    after: a6a26c92459c96e4f342e58d7e41c71956e7e62c9280e30e260df58409a3012c
  - root: event:team/task
    before: null
    after: 1688a2451eef9da19eaf45f12c8a27df07b1a6e56fa57ba603118f5201bb435b
  - root: event:todo/write
    before: null
    after: b978cff734e62143eb56c9125423ec275405eda969802d42aaf73ecb987d3b26
  - root: event:tool-workflow/agent-end
    before: null
    after: babf9ee4d1af62bf6c3a8103737f7a5e4e78ce179be835ce05a38803e15884b7
  - root: event:tool-workflow/agent-start
    before: null
    after: 5f26a6c20b37632f8f57729d171c671def4683d994ac6257a8dffcd855101627
  - root: event:tool-workflow/run-end
    before: null
    after: 42e0916e0dda5f6d1e7bb05d8514717147c036a79c9f36085683469516c1fd3f
  - root: event:tool-workflow/run-start
    before: null
    after: c1f9e0405de6d18cabb9ee70782a027f9bbdc57e5abec9dcccdd56119e2e9058
  - root: event:tool/call
    before: null
    after: 3b1be838223869fe0a08210db85bf773796ed3f2373ac16555dff227cade0c48
  - root: event:tool/code-dispatch
    before: null
    after: c14c2fdd439461cfc85105c6f620b0f62f799e3a69fb48196e938ec045aa0390
  - root: event:tool/code-dispatch-start
    before: null
    after: 9eb21c10fc675e1fa4184e5eecc9697aa87054ffd836d49428174897f0e64b62
  - root: event:tool/result
    before: null
    after: a79feb023a08a8b73d254e29e78f13045b6773ce377b0c4156fcdf1368c146ab
  - root: event:turn/end
    before: null
    after: 84c24f1209fc3e0153de6ac85d58fd6968b851f955e0e761b92321053956609e
  - root: event:turn/start
    before: null
    after: aa0957eca50aeb28bcd2e6930b95809926edacb550c8c340ba526ba6b861b3d8
  - root: event:user/message
    before: null
    after: e950c87ba49bd8175b8a670b319a599d5ed14cde996540d5ba91a141fad68781
  - root: event:web/hosted-search-llm-request
    before: null
    after: cf6e3aaf1e2de6480aa0157730a41b9a492108a55304100b0f7e112711dd4331
```

<a id="changes"></a>
## Structural changes

<!-- persistence-release-changes:start -->

This entry establishes the historical comparison starting point. Its declaration lists every extracted root; it makes no compatibility judgment about earlier versions.

<!-- persistence-release-changes:end -->

<a id="verification"></a>
## Verification

The root names and recorded digests in the [format declaration](../historical-formats/v0.md#declaration) agree with the corresponding inventory entries. This comparison uses the recorded values. It does not establish the compatibility of historical readers or reproduce the tagged build.

<a id="dev-note"></a>
## Dev Note

None.
