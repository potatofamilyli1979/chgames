---
license: mit
tags:
  - go
  - weiqi
  - baduk
  - katago
  - onnx
  - onnxruntime-web
  - webgpu
  - wasm
---

# GobanLens v3 — Multi-Board KataGo `b10c128` ONNX (9×9, 13×13, 19×19)

Browser-ready dynamic-shape (`[B, 22, H, W]`, `[B, 19]`) ONNX conversions of the official KataGo v8 network **`kata1-b10c128-s1141046784-d204142634`** for zero-server local browser inference (`onnxruntime-web`, WebGPU + WASM, `ir_version=9`).

## Attribution & License

- **Upstream weights:** Official KataGo distributed training checkpoint `kata1-b10c128-s1141046784-d204142634.txt.gz` from [katagotraining.org](https://katagotraining.org/networks/) (KataGo / David Wu et al., MIT License).
- **Conversion:** Lossless FP16 weight-only (`Cast(FP16->FP32)`, `do_constant_folding=False`, `ir_version=9`) and Weight-Only Per-Channel INT8 (`do_constant_folding=False`, `ir_version=9`) dynamic-spatial ONNX exports with verified exact parity against native `katago v1.16.4` (`kata-raw-nn 0`).

## Files & Integrity

| File | Precision | Size | SHA-256 | Max Winrate Err (11 pos, 9/13/19) | Max Lead Err | Min Policy Cos | Min Ownership Cos |
|---|---|---:|---|---:|---:|---:|---:|
| `katago_b10c128_fp16.onnx` *(default)* | Weight-only FP16→FP32 | 5.78 MB (`6,059,041` B) | `c543b8fd3b30318c0aeee76a78d3b5ac12d0242925563b814121e399ab7c82c5` | `0.00026` | `0.0035` pts | `0.999998` | `0.999999` |
| `katago_b10c128_int8.onnx` *(compact)* | Weight-only INT8 (FP32 stem/heads) | 3.19 MB (`3,344,721` B) | `e49fe8199a5338cdbfaab28da618e9e27643af478c49580eb3b53a63806f3717` | `0.03131` | `0.5126` pts | `0.990589` | `0.997058` |

## ONNX I/O Contract (KataGo V7 Inputs, Model v8 Outputs)

- **Inputs:**
  - `bin_inputs`: `float32[B, 22, H, W]` — exact KataGo `fillRowV7` spatial planes (on-board mask, pla/opp stones, 1/2/3 liberties, ko-ban, 5-move history, 4 ladder planes, current area planes).
  - `global_inputs`: `float32[B, 19]` — exact KataGo `fillRowV7` global vector (5 pass-history flags, `self_komi/20`, ko/suicide/scoring/tax rules, `passWouldEndPhase`, komi parity triangle wave).
- **Outputs (from side-to-play `pla` perspective):**
  - `policy_board`: `float32[B, H, W]` — raw move logits
  - `policy_pass`: `float32[B, 1]` — raw pass logit
  - `value_logits`: `float32[B, 3]` — softmax `[win_pla, loss_pla, no_result]`
  - `score_raw`: `float32[B, 4]` — `scoreMean = 20 * score_raw[:, 0]`, `lead = 20 * score_raw[:, 2]`
  - `ownership`: `float32[B, H, W]` — `tanh` territory ownership in `[-1, +1]`
