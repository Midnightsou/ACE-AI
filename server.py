import hmac
import logging
import os
import subprocess
import tempfile
from pathlib import Path

from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask

app = FastAPI()
logger = logging.getLogger(__name__)
SECRET = os.environ.get("LITEPARSE_SECRET", "")
MAX_BYTES = 5 * 1024 * 1024
ALLOWED_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".pdf", ".tif", ".tiff"}
MAX_TTS_CHARACTERS = 5000
VOICE_MAP = {
    "en": "en-NG-EzinneNeural",
    "en-ng": "en-NG-EzinneNeural",
    "en-female": "en-NG-EzinneNeural",
    "yo": "en-NG-EzinneNeural",
    "yo-ng": "en-NG-EzinneNeural",
    "ha": "en-NG-AbeoNeural",
    "ha-ng": "en-NG-AbeoNeural",
    "pidgin": "en-NG-AbeoNeural",
    "en-male": "en-NG-AbeoNeural",
}
ALLOWED_VOICES = frozenset(VOICE_MAP.values())


class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TTS_CHARACTERS)
    language: str = Field(default="en", max_length=32)
    voice: str | None = Field(default=None, max_length=64)
    rate: str = Field(default="+0%", pattern=r"^[+-]\d{1,2}%$")


def authorize(x_secret: str) -> None:
    if not SECRET:
        raise HTTPException(503, "Speech service authentication is not configured")
    if not hmac.compare_digest(x_secret.encode("utf-8"), SECRET.encode("utf-8")):
        raise HTTPException(401, "Unauthorized")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/parse")
def parse(file: UploadFile = File(...), x_secret: str = Header(default="")):
    authorize(x_secret)

    data = file.file.read(MAX_BYTES + 1)
    if not data:
        raise HTTPException(400, "Empty file")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "File exceeds 5 MB limit")

    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_SUFFIXES:
        suffix = ".bin"

    path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as temporary:
            temporary.write(data)
            path = temporary.name

        try:
            result = subprocess.run(
                ["lit", "parse", path, "--format", "markdown", "-q"],
                capture_output=True,
                text=True,
                timeout=45,
                check=False,
            )
        except subprocess.TimeoutExpired as error:
            raise HTTPException(504, "Document parsing timed out") from error
        except FileNotFoundError as error:
            raise HTTPException(503, "LiteParse is unavailable") from error

        if result.returncode != 0:
            detail = result.stderr[:300].strip() or "Parse failed"
            raise HTTPException(422, detail)
        return {"text": result.stdout.strip()}
    finally:
        if path and os.path.exists(path):
            os.unlink(path)


@app.post("/tts")
async def text_to_speech(request: TTSRequest, x_secret: str = Header(default="")):
    authorize(x_secret)

    text = request.text.strip()
    if not text:
        raise HTTPException(400, "Text is required")

    rate_value = int(request.rate[:-1])
    if abs(rate_value) > 30:
        raise HTTPException(400, "Speech rate must be between -30% and +30%")

    language = request.language.strip().lower()
    selected_voice = request.voice or VOICE_MAP.get(language, "en-NG-EzinneNeural")
    if selected_voice not in ALLOWED_VOICES:
        raise HTTPException(400, "Unsupported speech voice")

    import edge_tts

    output_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as temporary:
            output_path = temporary.name

        communicator = edge_tts.Communicate(text, voice=selected_voice, rate=request.rate)
        await communicator.save(output_path)
        return FileResponse(
            output_path,
            media_type="audio/mpeg",
            filename="ace-voice.mp3",
            background=BackgroundTask(os.unlink, output_path),
        )
    except Exception as error:
        logger.exception("Neural speech synthesis failed")
        if output_path and os.path.exists(output_path):
            os.unlink(output_path)
        raise HTTPException(502, "Speech synthesis failed") from error
