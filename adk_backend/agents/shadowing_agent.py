import asyncio
import json
import logging
from typing import Any

from google.adk.agents import LlmAgent
from pydantic import BaseModel, Field

from ..schemas.shadowing_schemas import PhonemeFeedbackItem
from ..services.gemini_client import describe_output_language, normalize_ui_locale
from ..tools.whisper_tools import (
    evaluate_acoustics_and_alignment,
    transcribe_and_analyze_audio,
)
from . import get_local_model
from .runner import execute_adk_agent_json

logger = logging.getLogger(__name__)


class CoachingFeedbackOutput(BaseModel):
    """Schema for LLM qualitative coaching only; numeric scores are never accepted from LLM."""

    scoreExplanation: str = ""
    feedback: str = ""
    pronunciationFeedback: list[PhonemeFeedbackItem] = Field(default_factory=list)
    intonationTips: list[str] = Field(default_factory=list)
    improvementSuggestions: list[str] = Field(default_factory=list)
    actionableImprovements: list[str] = Field(default_factory=list)
    recommendedRetryText: str | None = None


ShadowingCoachingNotes = CoachingFeedbackOutput


SHADOWING_AGENT_INSTRUCTION = """You are an expert English and Japanese speech, phonetics, and shadowing coach.
You will receive deterministic acoustic measurements, speech rate, F0 pitch variation (in Hz and Semitones),
and Top 2-3 priority word-level alignment targets that have ALREADY been computed from the learner's recording.

Your ONLY job is to generate concise, encouraging, actionable qualitative coaching grounded in those exact facts:
- scoreExplanation: 1-2 sentences explaining the measured performance honestly.
- feedback: Concise coaching summary (can match scoreExplanation).
- pronunciationFeedback: 1-3 items pointing ONLY to the Top 2-3 priority omitted/substituted targets:
  { targetWord, readingOrIpa, category, observedIssue, actionableTip, severity: "high"|"medium"|"low" }
  For actionableTip, guide the learner with the 1-1-1 Phrase-Build drill (say the isolated word 1x, then a 2-3 word local phrase chunk 1x, then the full sentence 1x).
- intonationTips: 1-3 specific pitch/rhythm/intonation tips referencing their measured Semitone F0 variation or unplanned pauses.
- improvementSuggestions: 2-3 short actionable practice steps (including 1-1-1 Phrase-Build when helpful).
- actionableImprovements: Same 2-3 short actionable practice steps.
- recommendedRetryText: Specific short phrase to practice next (from target script).

Guardrails:
- Do NOT invent phonetic faults for matched ("correct") words or blame self-repair false starts.
- For any "stt_uncertain" items, hedge with uncertainty (e.g., "The speech recognizer may have misheard...") instead of asserting an articulation error.
- Do NOT invent transcript text or change numeric scores.
Respond ONLY with a single JSON object matching the keys above.
"""


def create_shadowing_agent() -> LlmAgent:
    """Creates the ADK 2.x ShadowingAgent with local LLM for qualitative coaching."""
    return LlmAgent(
        name="shadowing_agent",
        model=get_local_model(temperature=0.2),
        instruction=SHADOWING_AGENT_INSTRUCTION,
        tools=[transcribe_and_analyze_audio],
    )


COACHING_AGENT_INSTRUCTION = """/no_think
You are an expert English and Japanese shadowing coach.
You receive pre-computed deterministic scores, acoustic measurements (including Semitone F0 std and unplanned pauses), and the Top 2-3 priority mismatched words (plus optional stt_uncertain candidates).
Do NOT call any tools. Do NOT output <think> blocks, explanations, or markdown fences.
Guardrails:
- Focus ONLY on the Top 2-3 mismatchedWords; never invent phonetic faults for matched words or self-repairs.
- Hedge any stt_uncertain item with uncertainty (e.g. "The speech recognizer may have misheard...").
- Suggest the 1-1-1 Phrase-Build drill (1x isolated word -> 1x local phrase chunk -> 1x full sentence) in tips.
Respond ONLY with a single raw JSON object containing:
- "scoreExplanation": 1-2 short sentences explaining the measured performance.
- "pronunciationFeedback": 1-3 items {"targetWord", "readingOrIpa", "category", "observedIssue", "actionableTip", "severity": "high"|"medium"|"low"}.
- "intonationTips": 1-2 short tips referencing measured Semitone F0 variation or unplanned pauses.
- "improvementSuggestions": 2-3 short actionable practice steps using 1-1-1 Phrase-Build.
"""


def create_coaching_agent() -> LlmAgent:
    """Creates a lightweight, tool-free ADK 2.x LlmAgent for fast qualitative coaching."""
    return LlmAgent(
        name="shadowing_coaching_agent",
        model=get_local_model(temperature=0.2),
        instruction=COACHING_AGENT_INSTRUCTION,
        tools=[],
    )


def _build_phrase_chunk(target_text: str, target_word: str, language: str, token_index: int | None = None) -> str:
    """Extracts a compact 2-3 word local phrase chunk around target_word for 1-1-1 Phrase-Build."""
    if not target_text:
        return target_word
    if language == "ja":
        idx = target_text.find(target_word)
        if idx >= 0:
            start = max(0, idx - 3)
            end = min(len(target_text), idx + len(target_word) + 3)
            return target_text[start:end].strip()
        return target_word
    words = target_text.split()
    if not words:
        return target_word
    pos = token_index if (token_index is not None and 0 <= token_index < len(words)) else None
    if pos is None:
        lower_w = target_word.lower()
        for i, w in enumerate(words):
            if lower_w in w.lower():
                pos = i
                break
    if pos is None:
        return target_word
    lo = max(0, pos - 1)
    hi = min(len(words), pos + 2)
    return " ".join(words[lo:hi])


def _select_priority_errors(det_report: dict[str, Any], limit: int = 3) -> list[dict[str, Any]]:
    """Selects Top 2-3 priority omitted/substituted errors, excluding stt_uncertain and self_repair."""
    priority_tokens = det_report.get("priorityTokens") or []
    ranked = [
        t for t in priority_tokens
        if t.get("status") in ("omitted", "substituted")
    ]
    if ranked:
        return ranked[:limit]
    return [
        w for w in (det_report.get("wordDiff") or [])
        if w.get("status") in ("omitted", "substituted")
    ][:limit]


def _build_recommended_retry_chunk(
    target_text: str,
    language: str,
    priority_errors: list[dict[str, Any]],
) -> str:
    """Returns a compact 2-3 word local phrase chunk around the top priority error word."""
    if priority_errors:
        top = priority_errors[0]
        top_word = str(top.get("expectedWord") or top.get("word") or "").strip()
        if top_word:
            chunk = _build_phrase_chunk(target_text, top_word, language, top.get("index"))
            if chunk:
                max_len = 32 if language == "ja" else 72
                return chunk[:max_len].strip()
    cleaned = (target_text or "").strip()
    if not cleaned:
        return ""
    if language == "ja":
        for sep in ("。", "！", "？", "、", "\n"):
            idx = cleaned.find(sep)
            if 0 < idx <= 24:
                return cleaned[: idx + 1].strip()
        return (cleaned[:24].strip() + "…") if len(cleaned) > 24 else cleaned
    words = cleaned.split()
    if len(words) <= 6 and len(cleaned) <= 72:
        return cleaned
    return " ".join(words[:6])[:72].rstrip() + "…"


def _build_deterministic_coaching(
    det_report: dict[str, Any],
    language: str,
    ui_locale: str = "en",
) -> dict[str, Any]:
    """Builds 4-locale deterministic qualitative coaching when LLM is unavailable or partial."""
    locale = normalize_ui_locale(ui_locale)
    dims = det_report.get("dimensions") or {}
    metrics = det_report.get("metrics") or {}
    overall = float(det_report.get("overallScore", 0.0))
    accuracy = float(det_report.get("accuracyScore", dims.get("contentAccuracy", 0.0)))
    pronunciation = float(det_report.get("pronunciationScore", dims.get("pronunciation", 0.0)))
    fluency = float(det_report.get("fluencyScore", dims.get("fluency", 0.0)))
    prosody = float(det_report.get("prosodyScore", dims.get("prosody", 0.0)))
    f0_std = float(det_report.get("f0StdHz", metrics.get("f0StdHz", 0.0)) or 0.0)
    f0_std_st = float(det_report.get("f0StdSt", metrics.get("f0StdSt", 0.0)) or 0.0)
    pause_count = int(det_report.get("pauseCount", metrics.get("pauseCount", 0)) or 0)
    unplanned_pauses = int(
        det_report.get("unplannedPauseCount", metrics.get("unplannedPauseCount", pause_count)) or 0
    )
    is_clipped = bool(det_report.get("isClipped", metrics.get("isClipped", False)))
    rate_val = float(det_report.get("speechRateValue", metrics.get("speechRateValue", 0.0)) or 0.0)
    target_rate = float(det_report.get("targetRateValue", metrics.get("targetRateValue", 135.0)) or 135.0)
    target_text = str(det_report.get("targetText") or "")
    unit = "Moras/min" if language == "ja" else "WPM"

    copy = {
        "en": {
            "category": "Articulation & Lexical Accuracy",
            "discrepancy": lambda w: f"Discrepancy on '{w}'.",
            "tip": lambda w, ch: (
                f"1-1-1 Phrase-Build drill: say '{w}' 1x clearly, "
                f"then the chunk '{ch}' 1x, then the full sentence 1x."
            ),
            "narrow_st": lambda st, hz: (
                f"Pitch range was narrow ({st:.2f} ST / {hz:.1f} Hz); "
                "exaggerate stressed syllables and phrase-final pitch drops."
            ),
            "narrow_hz": lambda hz: (
                f"Pitch variation was narrow (F0 std {hz:.1f} Hz); "
                "exaggerate stressed syllables and pitch drops."
            ),
            "mirror": "Match the speaker's phrase-final rise/fall contour and stressed vowel peaks.",
            "pauses": lambda n: (
                f"Detected {n} unplanned mid-clause pauses (>=250ms); "
                "aim to link words smoothly across each clause."
            ),
            "clipped": (
                "Microphone clipping was detected; lower input gain or step back 15-25 cm "
                "for cleaner clarity."
            ),
            "drill_focus": lambda fw: (
                f"Use the 1-1-1 Phrase-Build drill on {fw}: "
                "1x isolated word, 1x local phrase chunk, 1x full sentence."
            ),
            "review_acc": "Review omitted or substituted words using 1-1-1 Phrase-Build before your next take.",
            "uncertain": lambda w: (
                f"The speech recognizer may have misheard '{w}'; "
                "try articulating that chunk slightly more crisply."
            ),
            "fluency_tip": "Reduce unplanned mid-clause hesitations by shadowing one short clause at a time.",
            "prosody_tip": "Listen with headphones and mirror the speaker's pitch contour and rhythm.",
            "keep_going": "Maintain this clear articulation while increasing shadowing speed slightly.",
            "summary": (
                f"Measured {overall:.1f}% overall: {accuracy:.1f}% accuracy, {fluency:.1f}% fluency, "
                f"{pronunciation:.1f}% pronunciation, {prosody:.1f}% prosody. "
                f"Speech rate was {rate_val:.1f} {unit} (target {target_rate:.1f} {unit})."
            ),
            "enc_high": "Strong shadowing take! Keep refining rhythm and phrase-final pitch contours.",
            "enc_std": "Solid effort—focus on the top two drills below and try another take right away.",
        },
        "ja": {
            "category": "発音・語彙の正確さ",
            "discrepancy": lambda w: f"「{w}」にズレが見られました。",
            "tip": lambda w, ch: (
                f"1-1-1フレーズ練習：「{w}」を単体で1回、塊「{ch}」で1回、最後に文全体を通して1回発音しましょう。"
            ),
            "narrow_st": lambda st, hz: (
                f"音程の変化幅がやや平坦です（{st:.2f} ST / {hz:.1f} Hz）。"
                "アクセントの核や文末の抑揚を意識しましょう。"
            ),
            "narrow_hz": lambda hz: (
                f"音程の変化幅がやや狭めです（F0標準偏差 {hz:.1f} Hz）。"
                "強勢と文末の抑揚を大きくつけましょう。"
            ),
            "mirror": "話者の文末の上昇・下降イントネーションと強勢母音のピークをなぞりましょう。",
            "pauses": lambda n: (
                f"文の途中で意図しない停止（250ms以上）が{n}回検出されました。"
                "フレーズ単位で滑らかにつなげましょう。"
            ),
            "clipped": "マイク入力の音割れが検出されました。入力音量を下げるか15〜25cm離れて録音してください。",
            "drill_focus": lambda fw: (
                f"{fw} を対象に1-1-1フレーズ練習（単語1回 → 短い塊1回 → 文全体1回）を行いましょう。"
            ),
            "review_acc": "抜けた語や言い換わった語を1-1-1フレーズ練習で確認してから再録音しましょう。",
            "uncertain": lambda w: (
                f"音声認識が「{w}」を聞き取りづらかった可能性があります。語尾や子音をはっきり発音してみてください。"
            ),
            "fluency_tip": "短い節ごとに区切ってシャドーイングし、途中の言い淀みを減らしましょう。",
            "prosody_tip": "イヤホンで細部まで聴き、話者の抑揚とリズムをやや大げさに真似してみてください。",
            "keep_going": "この明瞭な発音を保ちつつ、少しずつ再生速度に追いついてみましょう。",
            "summary": (
                f"総合スコア {overall:.1f}%（正確さ {accuracy:.1f}%・流暢さ {fluency:.1f}%・"
                f"発音 {pronunciation:.1f}%・韻律 {prosody:.1f}%）。"
                f"発話速度は {rate_val:.1f} {unit}（お手本 {target_rate:.1f} {unit}）。"
            ),
            "enc_high": "素晴らしいシャドーイングです！リズムと文末の抑揚をさらに磨きましょう。",
            "enc_std": "良い取り組みです。下の2つの重点ドリルを意識して、もう1回試してみましょう。",
        },
        "zh-Hant": {
            "category": "發音與字詞準確度",
            "discrepancy": lambda w: f"「{w}」的唸法與原文有落差。",
            "tip": lambda w, ch: (
                f"1-1-1 短語建構練習：先單唸「{w}」1 次，再連同片語「{ch}」唸 1 次，最後完整唸完整句 1 次。"
            ),
            "narrow_st": lambda st, hz: (
                f"音高起伏偏平（{st:.2f} ST / {hz:.1f} Hz），建議加強重音音節與句尾語調變化。"
            ),
            "narrow_hz": lambda hz: (
                f"音高變化偏窄（F0 標準差 {hz:.1f} Hz），建議拉大重音與句尾抑揚對比。"
            ),
            "mirror": "模仿原講者在句尾的升降語調，並拉開重音母音的音高對比。",
            "pauses": lambda n: (
                f"偵測到 {n} 次非預期句中停頓（>=250ms），試著以意群為單位流暢連音。"
            ),
            "clipped": "偵測到麥克風爆音（削波），建議降低收音增益或距離麥克風 15–25 公分錄製。",
            "drill_focus": lambda fw: (
                f"針對 {fw} 進行 1-1-1 短語建構練習：單字 1 次 → 局部短語 1 次 → 完整句子 1 次。"
            ),
            "review_acc": "下一次錄音前，先用 1-1-1 短語建構法複習漏唸或替換的詞彙。",
            "uncertain": lambda w: (
                f"語音辨識可能未完全聽清「{w}」，建議放慢半拍並將子音與字尾唸清楚。"
            ),
            "fluency_tip": "每次先跟讀一小段意群，減少句中猶豫與停頓。",
            "prosody_tip": "戴上耳機仔細聆聽，適度誇大模仿講者的語調起伏與節奏。",
            "keep_going": "維持目前清晰的咬字表現，並嘗試稍微提升跟讀流暢度。",
            "summary": (
                f"綜合表現 {overall:.1f}%：內容準確度 {accuracy:.1f}%、流暢度 {fluency:.1f}%、"
                f"發音清晰度 {pronunciation:.1f}%、語調節奏 {prosody:.1f}%。"
                f"語速為 {rate_val:.1f} {unit}（目標 {target_rate:.1f} {unit}）。"
            ),
            "enc_high": "這次跟讀表現非常紮實！繼續精進節奏感與句尾語調會更自然。",
            "enc_std": "很棒的練習！先專注下方兩項重點訓練，立刻再錄一次效果會更明顯。",
        },
        "zh-Hans": {
            "category": "发音与字词准确度",
            "discrepancy": lambda w: f"「{w}」的读法与原文存在偏差。",
            "tip": lambda w, ch: (
                f"1-1-1 短语构建练习：先单读「{w}」1 次，再连同短语「{ch}」读 1 次，最后流畅读完整句 1 次。"
            ),
            "narrow_st": lambda st, hz: (
                f"音高起伏偏平（{st:.2f} ST / {hz:.1f} Hz），建议加强重音音节与句尾语调变化。"
            ),
            "narrow_hz": lambda hz: (
                f"音高变化偏窄（F0 标准差 {hz:.1f} Hz），建议拉大重音与句尾抑扬对比。"
            ),
            "mirror": "模仿原讲者在句尾的升降语调，并拉开重音元音的音高对比。",
            "pauses": lambda n: (
                f"检测到 {n} 次非预期句中停顿（>=250ms），试着以意群为单位流畅连读。"
            ),
            "clipped": "检测到麦克风爆音（削波），建议降低收音增益或距离麦克风 15–25 厘米录制。",
            "drill_focus": lambda fw: (
                f"针对 {fw} 进行 1-1-1 短语构建练习：单词 1 次 → 局部短语 1 次 → 完整句子 1 次。"
            ),
            "review_acc": "下一次录音前，先用 1-1-1 短语构建法复习漏读或替换的词汇。",
            "uncertain": lambda w: (
                f"语音识别可能未完全听清「{w}」，建议放慢半拍并将辅音与词尾读清楚。"
            ),
            "fluency_tip": "每次先跟读一小段意群，减少句中犹豫与停顿。",
            "prosody_tip": "戴上耳机仔细聆听，适度放大模仿讲者的语调起伏与节奏。",
            "keep_going": "维持目前清晰的咬字表现，并尝试稍微提升跟读流畅度。",
            "summary": (
                f"综合表现 {overall:.1f}%：内容准确度 {accuracy:.1f}%、流畅度 {fluency:.1f}%、"
                f"发音清晰度 {pronunciation:.1f}%、语调节奏 {prosody:.1f}%。"
                f"语速为 {rate_val:.1f} {unit}（目标 {target_rate:.1f} {unit}）。"
            ),
            "enc_high": "这次跟读表现非常扎实！继续打磨节奏感与句尾语调会更自然。",
            "enc_std": "很棒的练习！先专注下方两项重点训练，立刻再录一次效果会更明显。",
        },
    }[locale]

    priority_errors = _select_priority_errors(det_report, limit=3)
    feedback_items: list[dict[str, Any]] = []
    for item in priority_errors:
        target_w = item.get("expectedWord") or item.get("word", "")
        chunk = _build_phrase_chunk(target_text, target_w, language, item.get("index"))
        severity = "high" if item.get("isContentWord", True) and item.get("flCategory") else "medium"
        feedback_items.append(
            {
                "targetWord": target_w,
                "readingOrIpa": item.get("reading") or "",
                "category": copy["category"],
                "observedIssue": item.get("explanation") or copy["discrepancy"](target_w),
                "actionableTip": copy["tip"](target_w, chunk),
                "severity": severity,
            }
        )

    uncertain_items = [
        w for w in (det_report.get("wordDiff") or [])
        if w.get("status") == "stt_uncertain"
    ]

    intonation_tips: list[str] = []
    if f0_std_st > 0.0 and f0_std_st < 0.85:
        intonation_tips.append(copy["narrow_st"](f0_std_st, f0_std))
    elif f0_std_st == 0.0 and f0_std > 0.0 and f0_std < 8.0:
        intonation_tips.append(copy["narrow_hz"](f0_std))
    else:
        intonation_tips.append(copy["mirror"])

    if unplanned_pauses >= 2:
        intonation_tips.append(copy["pauses"](unplanned_pauses))
    if is_clipped:
        intonation_tips.append(copy["clipped"])

    improvements: list[str] = []
    if feedback_items:
        focus_words = ", ".join(f"'{it['targetWord']}'" for it in feedback_items[:2])
        improvements.append(copy["drill_focus"](focus_words))
    elif accuracy < 80.0:
        improvements.append(copy["review_acc"])
    if uncertain_items and not feedback_items:
        unc_w = uncertain_items[0].get("expectedWord") or uncertain_items[0].get("word", "")
        improvements.append(copy["uncertain"](unc_w))
    if fluency < 75.0:
        improvements.append(copy["fluency_tip"])
    if prosody < 75.0:
        improvements.append(copy["prosody_tip"])
    if not improvements:
        improvements.append(copy["keep_going"])

    explanation = copy["summary"]
    encouragement = copy["enc_high"] if overall >= 80.0 else copy["enc_std"]
    recommended_chunk = _build_recommended_retry_chunk(target_text, language, priority_errors)

    audio_coaching = {
        "phoneme_issues": [
            {
                "word": f["targetWord"],
                "phoneme_or_mora": f["readingOrIpa"],
                "observed_issue": f["observedIssue"],
                "how_to_fix": f["actionableTip"],
                "severity": f["severity"],
            }
            for f in feedback_items
        ],
        "rhythm_and_intonation_notes": intonation_tips,
        "top_2_actionable_drills": improvements[:2],
        "encouragement": encouragement,
    }

    return {
        "uiLocale": locale,
        "scoreExplanation": explanation,
        "feedback": explanation,
        "pronunciationFeedback": feedback_items,
        "intonationTips": intonation_tips,
        "improvementSuggestions": improvements,
        "actionableImprovements": improvements,
        "recommendedRetryText": recommended_chunk,
        "audioCoaching": audio_coaching,
        "phoneme_issues": audio_coaching["phoneme_issues"],
        "rhythm_and_intonation_notes": audio_coaching["rhythm_and_intonation_notes"],
        "top_2_actionable_drills": audio_coaching["top_2_actionable_drills"],
        "encouragement": encouragement,
    }


def merge_audio_coaching_into_report(
    det_report: dict[str, Any],
    coaching: dict[str, Any],
    model_name: str,
    coaching_source_prefix: str = "gemini_native_audio",
    category_label: str = "Native Audio Pronunciation",
) -> dict[str, Any]:
    """Merges structured AudioCoachingFeedback into a deterministic report and legacy fields."""
    merged = dict(det_report)
    merged["audioCoaching"] = coaching
    phoneme_issues = coaching.get("phoneme_issues") or []
    rhythm_notes = coaching.get("rhythm_and_intonation_notes") or []
    top_drills = coaching.get("top_2_actionable_drills") or []
    encouragement = str(coaching.get("encouragement") or "").strip()

    merged["phoneme_issues"] = phoneme_issues
    merged["rhythm_and_intonation_notes"] = rhythm_notes
    merged["top_2_actionable_drills"] = top_drills
    merged["encouragement"] = encouragement

    if phoneme_issues:
        merged["pronunciationFeedback"] = [
            {
                "targetWord": str(issue.get("word") or ""),
                "readingOrIpa": str(issue.get("phoneme_or_mora") or ""),
                "category": category_label,
                "observedIssue": str(issue.get("observed_issue") or ""),
                "actionableTip": str(issue.get("how_to_fix") or ""),
                "severity": issue.get("severity")
                if issue.get("severity") in ("low", "medium", "high")
                else "medium",
            }
            for issue in phoneme_issues
            if isinstance(issue, dict)
        ]
    if rhythm_notes:
        merged["intonationTips"] = rhythm_notes
    if top_drills:
        merged["improvementSuggestions"] = top_drills
        merged["actionableImprovements"] = top_drills
    if encouragement:
        merged["feedback"] = encouragement
        base_summary = str(det_report.get("scoreExplanation") or "").strip()
        merged["scoreExplanation"] = (
            f"{encouragement} ({base_summary})" if base_summary else encouragement
        )
    merged["coachingSource"] = f"{coaching_source_prefix}:{model_name}"
    return merged


def create_deterministic_shadowing_report(
    target_text: str,
    spoken_text: str,
    language: str,
    mode: str,
    duration_sec: float,
    target_duration_sec: float,
    acoustics: dict[str, Any] | None = None,
    whisper_info: dict[str, Any] | None = None,
    ref_comparison: dict[str, Any] | None = None,
    simulated_take: bool = False,
    ui_locale: str = "en",
) -> dict[str, Any]:
    """Generates a deterministic, hard-gated assessment report with acoustic & alignment evidence."""
    locale = normalize_ui_locale(ui_locale)
    eff_acoustics = acoustics or {
        "isSilent": not bool((spoken_text or "").strip()),
        "isValidWav": True,
        "durationSec": duration_sec,
        "rmsDb": -18.0 if (spoken_text or "").strip() else -90.0,
        "energyDb": -18.0 if (spoken_text or "").strip() else -90.0,
        "energyDynamicRangeDb": 8.0,
        "pauseCount": 0,
        "silenceRatio": 0.15 if (spoken_text or "").strip() else 1.0,
        "voicedFrames": 25 if (spoken_text or "").strip() else 0,
        "f0StdHz": 18.0 if (spoken_text or "").strip() else 0.0,
        "f0StdSt": 2.4 if (spoken_text or "").strip() else 0.0,
        "pitchContour": [],
    }

    det = evaluate_acoustics_and_alignment(
        target_text=target_text,
        recognized_text=spoken_text,
        language=language,
        duration_sec=duration_sec,
        target_duration_sec=target_duration_sec,
        acoustics=eff_acoustics,
        whisper_info=whisper_info,
        ref_comparison=ref_comparison,
        simulated_take=simulated_take,
        mode=mode,
        ui_locale=locale,
    )
    det["mode"] = mode
    det["language"] = language
    det["uiLocale"] = locale

    if not det.get("hardGateTriggered"):
        coaching = _build_deterministic_coaching(det, language, ui_locale=locale)
        det.update(coaching)

    return det


async def generate_coaching_and_merge(
    det_report: dict[str, Any],
    language: str,
    mode: str,
    ui_locale: str = "en",
) -> dict[str, Any]:
    """Runs ShadowingAgent for qualitative coaching ONLY, then strictly overrides all numeric scores.

    If hardGateTriggered is True, LLM is bypassed completely (R01/R02/R03).
    """
    locale = normalize_ui_locale(ui_locale or det_report.get("uiLocale"))
    if det_report.get("hardGateTriggered"):
        return det_report

    # Safe JSON-escaped inputs in prompt (C10); pass ONLY Top 2-3 priority errors to Qwen3.5
    mismatched_words = _select_priority_errors(det_report, limit=3)
    uncertain_words = [
        t for t in (det_report.get("priorityTokens") or [])
        if t.get("status") == "stt_uncertain"
    ][:2]
    prompt_payload = {
        "language": language,
        "uiLocale": locale,
        "mode": mode,
        "targetText": str(det_report.get("targetText") or "")[:240],
        "recognizedText": str(det_report.get("recognizedText") or "")[:240],
        "deterministicScores": {
            "overallScore": det_report["overallScore"],
            "accuracyScore": det_report["accuracyScore"],
            "fluencyScore": det_report["fluencyScore"],
            "pronunciationScore": det_report["pronunciationScore"],
            "prosodyScore": det_report["prosodyScore"],
        },
        "acoustics": {
            "durationSec": det_report.get("durationSec"),
            "rmsDb": det_report.get("rmsDb"),
            "pauseCount": det_report.get("pauseCount"),
            "unplannedPauseCount": det_report.get("unplannedPauseCount"),
            "silenceRatio": det_report.get("silenceRatio"),
            "f0StdHz": det_report.get("f0StdHz"),
            "f0StdSt": det_report.get("f0StdSt"),
            "isClipped": det_report.get("isClipped"),
            "durationLatencySec": det_report.get("durationLatencySec"),
            "speechRateValue": det_report.get("speechRateValue"),
            "targetRateValue": det_report.get("targetRateValue"),
        },
        "mismatchedWords": mismatched_words,
        "uncertainWords": uncertain_words,
    }

    prompt = (
        "Evaluate the following verified shadowing telemetry and return ONLY qualitative coaching JSON.\n"
        f"Coaching feedback output language: {describe_output_language(locale)}\n"
        f"Keep targetWord in the studied target language ({language}), and write scoreExplanation, "
        f"observedIssue, actionableTip, intonationTips, and improvementSuggestions strictly in {locale}.\n"
        f"<shadowing_evidence>\n{json.dumps(prompt_payload, ensure_ascii=False)}\n</shadowing_evidence>"
    )

    try:
        agent = create_coaching_agent()
        coaching = await asyncio.wait_for(
            execute_adk_agent_json(
                agent=agent,
                prompt=prompt,
                initial_state={},
                schema_model=ShadowingCoachingNotes,
            ),
            timeout=6.0,
        )
        # Preserve all deterministic numeric scores, diffs, and telemetry; merge only qualitative text
        merged = dict(det_report)
        merged["uiLocale"] = locale
        if coaching.get("scoreExplanation"):
            merged["scoreExplanation"] = coaching["scoreExplanation"]
        if coaching.get("feedback"):
            merged["feedback"] = coaching["feedback"]
        elif coaching.get("scoreExplanation"):
            merged["feedback"] = coaching["scoreExplanation"]
        if coaching.get("pronunciationFeedback"):
            merged["pronunciationFeedback"] = coaching["pronunciationFeedback"]
        if coaching.get("intonationTips"):
            merged["intonationTips"] = coaching["intonationTips"]
        if coaching.get("improvementSuggestions"):
            merged["improvementSuggestions"] = coaching["improvementSuggestions"]
        if coaching.get("actionableImprovements"):
            merged["actionableImprovements"] = coaching["actionableImprovements"]
        elif coaching.get("improvementSuggestions"):
            merged["actionableImprovements"] = coaching["improvementSuggestions"]
        if coaching.get("recommendedRetryText"):
            llm_retry = str(coaching["recommendedRetryText"]).strip()
            max_retry_len = 48 if language == "ja" else 90
            if llm_retry and len(llm_retry) <= max_retry_len:
                merged["recommendedRetryText"] = llm_retry

        # Build unified AudioCoachingFeedback alongside legacy fields
        pron_items = merged.get("pronunciationFeedback") or []
        audio_coaching = {
            "phoneme_issues": [
                {
                    "word": str(item.get("targetWord") or ""),
                    "phoneme_or_mora": str(item.get("readingOrIpa") or ""),
                    "observed_issue": str(item.get("observedIssue") or ""),
                    "how_to_fix": str(item.get("actionableTip") or ""),
                    "severity": item.get("severity")
                    if item.get("severity") in ("low", "medium", "high")
                    else "medium",
                }
                for item in pron_items
                if isinstance(item, dict)
            ],
            "rhythm_and_intonation_notes": list(merged.get("intonationTips") or [])[:4],
            "top_2_actionable_drills": list(merged.get("improvementSuggestions") or [])[:2],
            "encouragement": str(
                merged.get("feedback") or merged.get("scoreExplanation") or ""
            ),
        }
        merged["audioCoaching"] = audio_coaching
        merged["phoneme_issues"] = audio_coaching["phoneme_issues"]
        merged["rhythm_and_intonation_notes"] = audio_coaching["rhythm_and_intonation_notes"]
        merged["top_2_actionable_drills"] = audio_coaching["top_2_actionable_drills"]
        merged["encouragement"] = audio_coaching["encouragement"]
        merged["coachingSource"] = "adk_agent"
        return merged
    except Exception as exc:
        logger.info("ShadowingAgent qualitative coaching fallback triggered: %s", exc)
        merged = dict(det_report)
        merged["uiLocale"] = locale
        if merged.get("uiLocale") != det_report.get("uiLocale") or not merged.get("audioCoaching"):
            merged.update(_build_deterministic_coaching(merged, language, ui_locale=locale))
        merged["coachingSource"] = "deterministic_fallback"
        merged["status"] = "partial_coaching"
        return merged


async def evaluate_shadowing_with_agent(
    target_text: str,
    language: str,
    mode: str,
    duration_sec: float,
    target_duration_sec: float,
    audio_base64: str | None = None,
    mime_type: str | None = None,
    web_speech_transcript: str | None = None,
    ui_locale: str = "en",
) -> dict[str, Any]:
    """Evaluates shadowing attempt: deterministic acoustics + alignment FIRST, then ADK coaching."""
    import base64
    import uuid

    from ..config import TEMP_AUDIO_DIR
    from ..tools.whisper_tools import (
        analyze_wav_acoustics,
        convert_to_16khz_mono_wav,
        inspect_wav_header,
        transcribe_audio_with_whisper,
    )

    locale = normalize_ui_locale(ui_locale)

    # Simulated demo take (no audio bytes)
    if not audio_base64:
        spoken = (web_speech_transcript or "").strip()
        det = create_deterministic_shadowing_report(
            target_text=target_text,
            spoken_text=spoken,
            language=language,
            mode=mode,
            duration_sec=duration_sec,
            target_duration_sec=target_duration_sec,
            simulated_take=True,
            ui_locale=locale,
        )
        return await generate_coaching_and_merge(det, language=language, mode=mode, ui_locale=locale)

    file_id = uuid.uuid4().hex[:10]
    ext = ".wav" if mime_type and "wav" in mime_type else (".mp4" if mime_type and "mp4" in mime_type else ".webm")
    raw_path = TEMP_AUDIO_DIR / f"eval_{file_id}{ext}"
    wav_path = TEMP_AUDIO_DIR / f"eval_{file_id}_16k.wav"

    try:
        raw_path.write_bytes(base64.b64decode(audio_base64))
        hdr = inspect_wav_header(raw_path) if ext == ".wav" else {"isValidWav": False}
        if (
            hdr.get("isValidWav")
            and hdr.get("nchannels") == 1
            and hdr.get("sampwidth") == 2
            and hdr.get("framerate") == 16000
        ):
            acoustics = analyze_wav_acoustics(raw_path)
        elif ext == ".wav" and hdr.get("isValidWav") and (hdr.get("nchannels") != 1 or hdr.get("sampwidth") != 2):
            # Enforce R11: reject non-mono / non-16bit WAV directly via analyze_wav_acoustics
            acoustics = analyze_wav_acoustics(raw_path)
        else:
            try:
                convert_to_16khz_mono_wav(raw_path, wav_path)
                acoustics = analyze_wav_acoustics(wav_path)
            except Exception as conv_exc:
                acoustics = {
                    "isSilent": True,
                    "isValidWav": False,
                    "error": f"Audio decode/conversion error: {conv_exc}",
                    "durationSec": 0.0,
                    "rmsDb": -90.0,
                    "energyDb": -90.0,
                    "pauseCount": 0,
                    "silenceRatio": 1.0,
                    "voicedFrames": 0,
                    "pitchContour": [],
                    "f0StdHz": 0.0,
                }
        eval_wav = wav_path if wav_path.exists() else raw_path
        whisper_info: dict[str, Any] = {"text": "", "words": [], "meanConfidence": None}
        spoken = (web_speech_transcript or "").strip()

        if acoustics.get("isValidWav", False) and not acoustics.get("isSilent", True):
            whisper_info = await transcribe_audio_with_whisper(eval_wav, language=language)
            if (whisper_info.get("text") or "").strip():
                spoken = whisper_info["text"].strip()

        det = create_deterministic_shadowing_report(
            target_text=target_text,
            spoken_text=spoken,
            language=language,
            mode=mode,
            duration_sec=float(acoustics.get("durationSec") or duration_sec),
            target_duration_sec=target_duration_sec,
            acoustics=acoustics,
            whisper_info=whisper_info,
            simulated_take=False,
            ui_locale=locale,
        )
        return await generate_coaching_and_merge(det, language=language, mode=mode, ui_locale=locale)
    finally:
        raw_path.unlink(missing_ok=True)
        wav_path.unlink(missing_ok=True)
