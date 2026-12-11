# Audio voice assets

The TTS voice is a file, not a prompt. Voice design (the instruction lottery)
happens exactly once — at the reference draw. The winning reference is frozen
here as two artifacts:

1. the server's saved voice (`.voice.json` — deterministic codec codes), and
2. the source reference WAV it was encoded from.

**Never re-roll a chosen voice — restore it.** Every audition lesson in
`docs/audio-spike-plan.md` §6 is a story about what happens when a chosen
style is redrawn from text.

## Restore to a fresh Breeze server

Primary path — the voice file *is* the voice:

```bash
cp lianxi-slow.voice.json <breeze-tts2-fast-streaming-api>/voices/
# restart the server (scripts/start_breeze_mac.sh); voice_id 'lianxi-slow' is live
```

Fallback if the voice-file format ever changes across server versions —
re-register from the WAV (voice ids encode deterministically from the audio
bytes, so the same WAV reproduces the same voice):

```bash
curl -X POST http://127.0.0.1:8080/v1/voices \
  -F ref_audio=@lianxi-slow.wav \
  -F "ref_text=$(python3 -c "import json;print(json.load(open('lianxi-slow.voice.json'))['ref_text'])")" \
  -F name=lianxi-slow
```

## Lineage

| File (`.voice.json` + `.wav`) | What it is | Status |
|---|---|---|
| `lianxi` | Female, original pace | rejected for content (too fast) |
| `lianxi-slow` | Female, slow teaching register | **HOUSE VOICE · female** (chosen 2026-12-11) |
| `lianxi-slow-male` | Male take 1, mellow-steady | rejected |
| `lianxi-male-bright` | Male take 2, bright-crisp persona | persona liked; delivery too deliberate |
| `lianxi-m-narr` / `m-book` | Male, natural-register redraws | rejected |
| `lianxi-m-pod` | Male, podcast register | **HOUSE VOICE · male** (chosen 2026-12-11) |

Deployment: odd word ids → female (`lianxi-slow`), even → male (`lianxi-m-pod`)
— stable per word, alternating across the study stream.

Per-word generation is reproducible from these assets: `voice_id` + seed 1226
(recorded in the audio manifest `_meta`), the pinned MLX weights revision, and
the ffmpeg chain in `scripts/generate-audio.ts`.
