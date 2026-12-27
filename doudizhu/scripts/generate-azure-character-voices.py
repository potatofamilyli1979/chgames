#!/usr/bin/env python3
"""Generate the 42 fixed in-game phrases for each character with Azure AI Speech.

Human voices tide/stella can also be regenerated with --humans. The two AI players
use their character's own voice directory: public/voice/<character-id>/<clip>.wav.

Requirements:
  python3.13 -m venv .venv
  .venv/bin/pip install azure-cognitiveservices-speech
  # Put AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in doudizhu/.env.local.

Usage:
  .venv/bin/python scripts/generate-azure-character-voices.py
  .venv/bin/python scripts/generate-azure-character-voices.py --characters wusong,linchong
  .venv/bin/python scripts/generate-azure-character-voices.py --humans

All 15 AI characters now use provided/cloned voice sets (Li Kui in sounds/likui/;
the other 14 in sounds/<id>/ or sounds/full_voices/). This script currently only
regenerates the human tide/stella voices; the AI mappings below are kept for reference
and skipped via CUSTOM_VOICES.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import xml.sax.saxutils as sx
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

try:
    import azure.cognitiveservices.speech as speechsdk
except ImportError:
    print(
        "缺少 azure-cognitiveservices-speech。请先创建虚拟环境并安装：\n"
        "  python3.13 -m venv .venv\n"
        "  .venv/bin/pip install azure-cognitiveservices-speech",
        file=sys.stderr,
    )
    raise SystemExit(1)

ROOT = Path(__file__).resolve().parent.parent
VOICE_ROOT = ROOT / "public" / "voice"
LINES_PATH = ROOT / "src" / "audio" / "voice-lines.json"

# 角色音色设计。pass / double / no_double 使用单独风格，其余短语使用 style。
# 时迁用年轻男声 Yunxi（原 Yunxia 是儿童男声）；男玩家用无风格青年声线 Yunjie。
# 李逵使用 sounds/likui/ 里已经制作好的一整套，不在此脚本中生成。
# 宋江、潘金莲使用 sounds/<id>/ 的 anyvoice 克隆语音，也不在此脚本中重新生成。
CAST = {
    "songjiang": {
        "name": "宋江", "voice": "zh-CN-YunyangNeural", "style": "narration-professional",
        "rate": "-6%", "pitch": "-2%", "pass_style": "narration-professional",
        "double_style": "narration-professional",
    },
    "wusong": {
        "name": "武松", "voice": "zh-CN-YunzeNeural", "style": "serious",
        "rate": "+2%", "pitch": "-4%", "pass_style": "serious", "double_style": "serious",
    },
    "linchong": {
        "name": "林冲", "voice": "zh-CN-YunyeNeural", "style": "serious",
        "rate": "-5%", "pitch": "-5%", "pass_style": "calm", "double_style": "serious",
    },
    "luzhishen": {
        "name": "鲁智深", "voice": "zh-CN-YunjianNeural", "style": "cheerful",
        "rate": "-2%", "pitch": "-8%", "pass_style": "disgruntled", "double_style": "cheerful",
    },
    "shiqian": {
        "name": "时迁", "voice": "zh-CN-YunxiNeural", "style": "cheerful",
        "style_degree": "1.3", "rate": "+5%", "pitch": "+5Hz",
        "pass_style": "serious", "double_style": "cheerful",
    },
    "wuyong": {
        "name": "吴用", "voice": "zh-CN-YunfengNeural", "style": "cheerful",
        "rate": "-5%", "pitch": "+2%", "pass_style": "serious", "double_style": "cheerful",
    },
    "wudalang": {
        "name": "武大郎", "voice": "zh-CN-YunhaoNeural", "style": "advertisement-upbeat",
        "rate": "+6%", "pitch": "+10%", "pass_style": "advertisement-upbeat",
        "double_style": "advertisement-upbeat",
    },
    "sunerniang": {
        "name": "孙二娘", "voice": "zh-CN-XiaoyiNeural", "style": "cheerful",
        "rate": "+4%", "pitch": "-2%", "pass_style": "disgruntled", "double_style": "cheerful",
    },
    "husanniang": {
        "name": "扈三娘", "voice": "zh-CN-XiaoxiaoNeural", "style": "cheerful",
        "rate": "+2%", "pitch": "0%", "pass_style": "serious", "double_style": "excited",
    },
    "gudasao": {
        "name": "顾大嫂", "voice": "zh-CN-XiaoruiNeural", "style": "angry",
        "rate": "+5%", "pitch": "-4%", "pass_style": "angry", "double_style": "angry",
    },
    "panjinlian": {
        "name": "潘金莲", "voice": "zh-CN-XiaomoNeural", "style": "affectionate",
        "rate": "-5%", "pitch": "+3%", "pass_style": "sad", "double_style": "cheerful",
    },
    "wangpo": {
        "name": "王婆", "voice": "zh-CN-XiaomoNeural", "role": "SeniorFemale",
        "style": "cheerful", "rate": "-8%", "pitch": "-6%",
        "pass_style": "sad", "double_style": "cheerful",
    },
    "yanpoxi": {
        "name": "阎婆惜", "voice": "zh-CN-XiaomengNeural", "style": "chat",
        "rate": "+4%", "pitch": "+4%", "pass_style": "chat", "double_style": "chat",
    },
    "lishishi": {
        "name": "李师师", "voice": "zh-CN-XiaohanNeural", "style": "gentle",
        "rate": "-5%", "pitch": "+2%", "pass_style": "sad", "double_style": "gentle",
    },
}

# 人类“你”的男声/女声。tide 和 stella 是既有 voiceId，只换音频内容。
HUMAN_CAST = {
    "tide": {
        "name": "你·男声", "voice": "zh-CN-YunjieNeural", "style": "",
        "rate": "-2%", "pitch": "-3%", "pass_style": "", "double_style": "",
    },
    "stella": {
        "name": "你·女声", "voice": "zh-CN-XiaoyiNeural", "style": "cheerful",
        "style_degree": "1.2", "rate": "+2%", "pitch": "-2%",
        "pass_style": "cheerful", "double_style": "cheerful",
    },
}

ALL_CAST = {**CAST, **HUMAN_CAST}

# 已有自定义克隆语音的角色：默认 --characters all 不覆盖，显式指定时跳过。
CUSTOM_VOICES = {
    "songjiang", "panjinlian", "wusong", "linchong", "luzhishen", "shiqian",
    "wuyong", "wudalang", "sunerniang", "husanniang", "gudasao", "wangpo",
    "yanpoxi", "lishishi",
}

PASS_CLIPS = {"pass", "no_double"}


def speech_text(text: str) -> str:
    """Escape text and force 圈 to quān (first tone) instead of juàn.

    Azure's zh-CN SAPI phone set uses pinyin syllable + tone number. The default
    lexical reading of 圈 is often juàn in these voices, so both Q clips need the
    explicit phone. See:
    https://learn.microsoft.com/azure/ai-services/speech-service/speech-ssml-phonetic-sets#zh-cn
    """
    escaped = sx.escape(text)
    return escaped.replace(
        "圈",
        '<phoneme alphabet="sapi" ph="quan 1">圈</phoneme>',
    )
DOUBLE_CLIPS = {"double"}


def load_env() -> None:
    env_file = ROOT / ".env.local"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key, value)


def new_synth(env: dict[str, str], output: Path):
    config = speechsdk.SpeechConfig(
        subscription=env["AZURE_SPEECH_KEY"], region=env["AZURE_SPEECH_REGION"]
    )
    config.speech_synthesis_language = "zh-CN"
    config.set_speech_synthesis_output_format(
        speechsdk.SpeechSynthesisOutputFormat.Riff16Khz16BitMonoPcm
    )
    audio_config = speechsdk.audio.AudioOutputConfig(filename=str(output))
    return speechsdk.SpeechSynthesizer(speech_config=config, audio_config=audio_config)


def synthesize(env: dict[str, str], character_id: str, clip_id: str, text: str,
               cfg: dict[str, str], output: Path) -> tuple[str, str, int]:
    if clip_id in DOUBLE_CLIPS:
        style = cfg.get("double_style", "")
    elif clip_id in PASS_CLIPS:
        style = cfg.get("pass_style", "")
    else:
        style = cfg.get("style", "")
    role = cfg.get("role")
    role_attr = f' role="{role}"' if role else ""
    degree = cfg.get("style_degree")
    degree_attr = f' styledegree="{degree}"' if degree else ""
    prosody = f'<prosody rate="{cfg['rate']}" pitch="{cfg['pitch']}">{speech_text(text)}</prosody>'
    # Yunjie 等没有 style 的声线：不包 mstts:express-as，直接朗读。
    if style:
        inner = f'<mstts:express-as style="{style}"{role_attr}{degree_attr}>{prosody}</mstts:express-as>'
    else:
        inner = prosody
    ssml = f'''<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="http://www.w3.org/2001/mstts" xml:lang="zh-CN">
  <voice name="{cfg['voice']}">
    {inner}
  </voice>
</speak>'''
    last_error = ""
    for attempt in range(3):
        synth = new_synth(env, output)
        result = synth.speak_ssml_async(ssml).get()
        if result.reason == speechsdk.ResultReason.SynthesizingAudioCompleted:
            return character_id, clip_id, len(result.audio_data)
        details = result.cancellation_details
        last_error = f"{details.reason}: {details.error_details}"
        time.sleep(0.5 * (attempt + 1))
    raise RuntimeError(f"{character_id}/{clip_id}: {last_error}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--characters", default="all", help="逗号分隔的角色 id，或 all")
    parser.add_argument("--humans", action="store_true", help="同时生成人类 tide/stella 两套声音")
    parser.add_argument("--clips", default="all", help="逗号分隔的片段 id，或 all")
    parser.add_argument("--jobs", type=int, default=4, help="并发合成数（默认 4）")
    args = parser.parse_args()

    load_env()
    key = os.environ.get("AZURE_SPEECH_KEY", "")
    region = os.environ.get("AZURE_SPEECH_REGION", "")
    if not key or not region:
        print("缺少 AZURE_SPEECH_KEY / AZURE_SPEECH_REGION，请写入 .env.local 或环境变量。", file=sys.stderr)
        return 1

    requested = "all" if args.characters.strip().lower() == "all" else [
        item.strip() for item in args.characters.split(",") if item.strip()
    ]
    if requested == "all":
        ids = [cid for cid in CAST if cid not in CUSTOM_VOICES]
    else:
        custom = [cid for cid in requested if cid in CUSTOM_VOICES]
        ids = [cid for cid in requested if cid in ALL_CAST and cid not in CUSTOM_VOICES]
        unknown = [cid for cid in requested if cid not in ALL_CAST and cid not in CUSTOM_VOICES]
        if custom:
            print(f"跳过自定义语音角色 id: {', '.join(custom)}", file=sys.stderr)
        if unknown:
            print(f"忽略未知角色 id: {', '.join(unknown)}", file=sys.stderr)
    if args.humans:
        for cid in HUMAN_CAST:
            if cid not in ids:
                ids.append(cid)
    if not ids:
        print("没有要生成的角色。", file=sys.stderr)
        return 1

    lines = json.loads(LINES_PATH.read_text(encoding="utf-8"))
    requested_clips = (
        None
        if args.clips.strip().lower() == "all"
        else {item.strip() for item in args.clips.split(",") if item.strip()}
    )
    valid_clip_ids = {line["id"] for line in lines}
    if requested_clips is not None:
        unknown_clips = sorted(requested_clips - valid_clip_ids)
        if unknown_clips:
            print(f"忽略未知片段 id: {', '.join(unknown_clips)}", file=sys.stderr)
        requested_clips &= valid_clip_ids
        if not requested_clips:
            print("没有要生成的片段。", file=sys.stderr)
            return 1
    selected_lines = [
        line for line in lines
        if requested_clips is None or line["id"] in requested_clips
    ]
    tasks = []
    env = {**os.environ, "AZURE_SPEECH_KEY": key, "AZURE_SPEECH_REGION": region}
    for cid in ids:
        cfg = ALL_CAST[cid]
        out_dir = VOICE_ROOT / cid
        out_dir.mkdir(parents=True, exist_ok=True)
        for line in selected_lines:
            tasks.append((cid, line["id"], line["text"], cfg, out_dir / f"{line['id']}.wav"))

    print(f"生成 {len(tasks)} 个片段：{', '.join(ids)}")
    completed = 0
    errors: list[str] = []
    with ThreadPoolExecutor(max_workers=max(1, args.jobs)) as pool:
        futures = [
            pool.submit(synthesize, env, cid, clip_id, text, cfg, output)
            for cid, clip_id, text, cfg, output in tasks
        ]
        for future in as_completed(futures):
            try:
                cid, clip_id, size = future.result()
                completed += 1
                print(f"[{completed}/{len(tasks)}] {cid}/{clip_id} {size}B", flush=True)
            except Exception as exc:  # noqa: BLE001 - report all failed clips at the end.
                errors.append(str(exc))
                print(f"失败：{exc}", file=sys.stderr, flush=True)

    if errors:
        print(f"\n有 {len(errors)} 个片段失败：\n" + "\n".join(errors), file=sys.stderr)
        return 1
    print(f"\n完成：{completed} 个片段。生成后请运行 node scripts/trim-voice-silence.mjs <角色id列表>。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
