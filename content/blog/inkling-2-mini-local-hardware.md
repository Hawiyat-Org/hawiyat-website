---
draft: false
title: "Running a 26B Model on a Laptop: Inkling 2 Mini"
description: "Inkling 2 Mini scores 20.1 on the Artificial Analysis index in about 20 GB. What it takes to run locally, how fast it goes, and where the loop stops helping."
date: "2026-12-08"
author: "Hawiyat Team"
tags: [local models, inference, hardware, open weights, ai infrastructure]
keywords: [run llm locally, inkling 2 mini, 26b model laptop, local ai algeria, open weights inference, gpu memory llm]
---

**TL;DR.** Inkling 2 Mini is a 26.4B open-weights model from Thinking Machines that scores 20.1 on the Artificial Analysis Intelligence Index in about 20 GB of disk. It fits a 32 GB laptop at 128K context, decodes at 20 to 30 tokens per second on Apple silicon, and beats a 2024 datacenter model that needed twice the memory. Its looped layers buy reasoning depth, not facts.

![Inkling 2 Mini: 26.4B parameters, 3.4B active, about 20 GB on disk](/blog/inkling-2-mini-hero.png)

Most coverage of a model release answers one question: how high did it score. For anyone paying for the hardware, the more useful question is what machine the score requires. A model that wins a benchmark but needs two datacenter GPUs is a different product from one that runs on the laptop you already own.

Inkling 2 Mini is worth the second question because it does something rare: it adds compute per token instead of adding weights. The middle twelve layers run three times, so each token passes through 48 layers while the file stays at 26.4B parameters. Thinking Machines reports 48.2% on DeepSWE v1.1 and a 46.5% Vals Index, and Artificial Analysis independently [scores it 20.1](https://artificialanalysis.ai/models/inkling-2-mini) at a cost of $0.59 per index task.

This post covers what it takes to serve locally, what it actually runs at on real hardware, and where the loop stops helping.

## What Inkling 2 Mini is

Inkling 2 Mini is a looped mixture-of-experts model with 24 layers in four blocks of six. Layers 0 to 5 run once, layers 6 to 17 run three times with shared weights, and layers 18 to 23 run once. That gives 48 layer visits per token from 24 layers of stored weights, which is why the model card lists both 3.4B active parameters and 5.4B effective active parameters.

```mermaid
flowchart TD
  A["Prelude 0-5"] --> B1["Core pass 1"]
  B1 -->|gated message| B2["Core pass 2"]
  B1 -.- K1["own KV cache"]
  B2 -->|gated message| B3["Core pass 3"]
  B2 -.- K2["own KV cache"]
  B3 -.- K3["own KV cache"]
  B3 --> C["Coda 18-23"] --> D["LM head"]
```

Two details make the loop trainable. Each pass keeps its own KV cache and convolution state, so the cache behaves like a 48-layer model. And from the second pass on, every core sublayer reads a message from the previous pass through a gate that starts closed during training and opens gradually. The gate, not extra weights, is what teaches the model to use a second and third pass.

The rest of the spec is in the [model card](https://huggingface.co/thinkingmachines/Inkling-2-Mini): 128 routed experts with top-8, 20 sliding-window and 4 full-attention layers, hidden size 2,304, a 23-layer vision encoder, text and image input, 1M token context, Apache 2.0.

## Does a 26B model fit on a laptop?

Yes, inside a narrow band: 32 GB of memory and 128K of context. The weights are about 20 GB in the precision the lab trained them in, the vision projector adds 0.64 GB, the speculative draft adds 0.6 GB, and the KV cache adds 4.2 GB at 128K. Total near 25 GB.

![Resident memory by artifact and context length](/blog/inkling-memory-budget.png)

*Figure 1. Resident memory at three context lengths. The weights stay at 20 GB; the cache is the part that grows.*

| Configuration | Resident memory | Verdict |
|---|---|---|
| Official weights, 32K context | about 22 GB | comfortable on 32 GB |
| Official weights, 128K context | about 25 GB | the intended setup |
| Official weights, 1M context | about 53 GB | needs 64 GB or more |
| 4-bit GGUF file, 128K context | about 23 GB | works, quality not identical |

Three practical readings. On a 32 GB Mac, 128K context leaves room to work. On a 24 GB machine, it loads and then thrashes: a reported M4 Pro run dropped to 11.6 tokens per second under memory pressure. At the advertised 1M context, the footprint roughly doubles, and a 32 GB laptop will not hold it whatever the model card says about the window.

One trap worth naming: the official checkpoint is not a quantized copy of a bigger model. Most of it was trained and ships natively in NVFP4, with the last four layers in MXFP8, so there is no conversion loss. The 4-bit GGUF files floating around are lossy conversions, and comparing them to a dense model's FP8 weights compares quantizations rather than architectures.

## How fast does it actually go?

Published measurements put it at 20 to 30 tokens per second on Apple silicon and 47 to 97 on a single NVIDIA card, with speculative decoding pushing a 5090 to 220 or more. The spread is not vendor noise: it follows memory bandwidth, because every token re-reads about 5.4 GB of weights.

![Published single-stream decode throughput by hardware](/blog/inkling-throughput.png)

*Figure 2. Decode speed as reported by people running the model. Every bar is direct-labelled, so there is no axis to read.*

| Hardware | Decode, tokens/s | Source |
|---|---|---|
| RTX 5090, vLLM with DSpark | 220 to 330 | community run, full precision |
| RTX PRO 6000, no speculative decoding | 132 | community run, vLLM |
| RTX 4090, llama.cpp | 75 | llama-bench, IQ4_XS |
| DGX Spark, vLLM with DSpark | 40 to 60 typical | community run, official weights |
| M5 Pro Mac mini, llama.cpp | 30 | community run, IQ4_NL |
| M4 mini 16 GB, hybrid quant | 21 | community run, tighter quant |
| RTX 5050 8 GB with offload | 11 | community run, most experts in RAM |

The arithmetic behind those numbers is worth knowing before you buy hardware. At 5.4 GB read per token, a card with 1,792 GB/s of bandwidth has a ceiling near 330 tokens per second, and measured runs reach 29% of that ceiling. Memory bandwidth, not parameter count, is the spec that decides whether local inference feels usable.

Two engine warnings from the same runs. Upstream llama.cpp currently materializes a large F32 tensor for relative-position bias and falls back to CPU for some operations, which roughly halves throughput against a patched build. And the speculative decoding path in the official vLLM image crashes at warmup on some consumer Blackwell cards. Both are open bugs with fixes in flight, and both cost an afternoon.

## The loop gives depth, not knowledge

Looping buys multi-step reasoning and does nothing for recall. Thinking Machines published a companion research checkpoint that runs the same weights at one to five passes, which isolates the effect cleanly.

![Loop gains and the trained depth prior](/blog/inkling-loop-gains.png)

*Figure 3. One checkpoint at one and three passes. Multi-step work moves, closed-book recall does not.*

At fixed weights, going from one pass to three moved GraphWalks BFS at 256K context from 21.1% to 63.2%, and DeepSWE v1.1 from 0.7% to 47.4%. Closed-book factual questions barely moved: SimpleQA Verified went from 6.3% to 7.3%. Chain of thought got shorter as passes increased, 3,703 tokens down to 1,661, which is the real commercial argument: the same answers with less writing.

The counterweight is the most useful result in the release. Three passes is trained into the weights, not a runtime dial. Community testing that overrode the released checkpoint to four passes got 3.1% on math and GSM8K, with most generations looping. A smaller reproduction reached the same conclusion: a model trained at three passes is best at three, and a model trained at one does not improve when you loop it at inference. Pass count is closer to a load-bearing architectural choice than to a reasoning-effort setting.

## Where it sits against other models

![AA Intelligence Index against local weight memory](/blog/inkling-score-memory.png)

*Figure 4. Score against the memory each model needs on your own machine. The shaded band is what a 32 GB laptop can hold.*

On score, the newest comparable model wins. Qwen4-35B-A3B, released on 4 December 2026, scores 25 on the index against 20.1 for Inkling, but it needs about 40 GB of FP8 weights plus a 20.5 GB embedding table in host memory. That is not a laptop, and it is not a 24 GB card either.

| Model | AA Index | Local weight memory | Fits 32 GB |
|---|---|---|---|
| Qwen4-35B-A3B | 25.0 | about 40 GB plus 20 GB host | no |
| Inkling 2 Mini | 20.1 | about 20 GB | yes |
| Qwen3.8-27B | 20.1 | about 13.5 GB at 4-bit | yes |
| Llama 3.3 70B (Dec 2024) | 9.4 | about 35 GB at 4-bit | no |
| Qwen2.5-72B (2024) | 7.7 | about 36 GB at 4-bit | no |

Three caveats before anyone quotes that table. The scores come from different versions of the index, so a five point gap between 20.1 on v5.0 and 25 on v5.0.2 is directionally right and not a clean like-for-like. The memory column is weights at each model's most practical local precision, which is not the same quant level across rows. And the 2024 figures come from older index snapshots, where two aggregators disagree by more than a point.

What survives all three caveats is the shape: a 2026 laptop model scores about twice what a late-2024 datacenter model scored, at roughly half the memory.

## What we could not verify

We did not run this model. The measurements above are published by Thinking Machines, Artificial Analysis and community testers, and they are attributed at each point. Our contribution is arithmetic: the bytes per token model, the achieved-bandwidth share, the memory budget and the cost split are recomputed from published inputs.

The weakest claim here is the older-model score for Llama 3.3 70B, which ranges from 7.7 to 9.4 depending on the aggregator and the index version. Treat the direction as safe and the exact number as indicative. The most likely numbers to change are the llama.cpp and vLLM throughput figures, because both paths are under active repair.

## How to cite this

If you reference this post, cite it as: Hawiyat, "Running a 26B Model on a Laptop: Inkling 2 Mini", 8 December 2026. Primary sources are the [Thinking Machines launch post](https://thinkingmachines.ai/news/inkling-2-mini/), the [vLLM recipe](https://recipes.vllm.ai/thinkingmachines/Inkling-2-Mini?hardware=gb200), and the [Artificial Analysis model page](https://artificialanalysis.ai/models/inkling-2-mini).

## Frequently asked questions

**Is Inkling 2 Mini free to use commercially?** Yes. The weights are released under Apache 2.0, so you can download, modify and deploy them commercially without a licence fee. You pay for hardware and electricity instead.

**Can it run on a 24 GB GPU?** It loads with a 4-bit file and struggles. The weights are 15 to 20 GB before the KV cache, so a 24 GB card leaves almost nothing for context. Reported speeds on that class of machine sit between 10 and 20 tokens per second, and quality drops with the smaller file.

**Does the 1M token context work on a laptop?** Not on a 32 GB machine. The KV cache alone reaches about 32 GB at 1M tokens, so the resident footprint passes 50 GB. The window is real, the machine for it is not a laptop.

**Is the loop free performance?** No. It costs bandwidth and cache. Each token re-reads the looped weights, so decode speed depends on memory bandwidth, and each pass keeps its own KV cache. The gain is reasoning depth per written token, not lower cost per token.

**Does Hawiyat host this model?** We do not list it as a hosted option. If you want frontier models without owning the hardware, Hawiyat Composer plans start at 6,000 DA per month for Pro, 15,000 DA for MAX 5X and 30,000 DA for MAX 20X, with one API key and routing across models per task. Paid in DZD by CCP or Baridi Mob, no foreign card.

**Should I run it locally or use an API?** Run it locally when your data cannot leave the machine, when you need a fixed cost, or when you are offline. Use an API when you need the strongest model per task, because the best hosted models still score well above this one.

---

Related reading: [weight-space programming for small local models](/blog/weight-space-programming-small-local-models) and [how Hawiyat routes and caches LLM traffic](/blog/what-is-hawiyat-composer). Plans and prices are on the [pricing page](/pricing), and the managed systems catalog is on [services](/services).
