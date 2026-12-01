"""Contratos internos del Stem Lab (Demucs).

Este servicio es independiente de Music Lab y de ACE-Step. La API principal es
la única que puede construir ``SeparationRequest``; el cliente público nunca
envía rutas de audio. ``source_audio_path`` es una ruta resuelta por el backend
dentro del worker, no un valor aceptado desde el frontend.
"""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class StemName(StrEnum):
    VOCALS = "vocals"
    DRUMS = "drums"
    BASS = "bass"
    OTHER = "other"
    GUITAR = "guitar"
    PIANO = "piano"


class StemModel(StrEnum):
    HTDEMUCS = "htdemucs"
    HTDEMUCS_6S = "htdemucs_6s"


class StemFormat(StrEnum):
    WAV = "wav"
    MP3 = "mp3"


class JobStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    CANCELLED = "cancelled"


# Contrato del worker. Debe coincidir con StemWorkerStatusName de shared-types.
# El mapeo a StemJobStatusName (Prisma/API) lo hace la API, no el worker.
WORKER_JOB_STATUSES: tuple[JobStatus, ...] = tuple(JobStatus)


FOUR_STEM_NAMES: tuple[StemName, ...] = (
    StemName.VOCALS,
    StemName.DRUMS,
    StemName.BASS,
    StemName.OTHER,
)
SIX_STEM_NAMES: tuple[StemName, ...] = (*FOUR_STEM_NAMES, StemName.GUITAR, StemName.PIANO)

STEM_MODEL_STEMS: dict[StemModel, tuple[StemName, ...]] = {
    StemModel.HTDEMUCS: FOUR_STEM_NAMES,
    StemModel.HTDEMUCS_6S: SIX_STEM_NAMES,
}

OperationName = Literal["separate"]


class SeparationRequest(BaseModel):
    """Petición interna API -> worker. ``source_audio_path`` no viene del cliente."""

    model_config = ConfigDict(extra="forbid")

    job_id: str = Field(min_length=1, max_length=128)
    source_audio_path: str = Field(min_length=1)
    model: StemModel
    stems: list[StemName] | None = Field(default=None, max_length=6)
    output_format: StemFormat = StemFormat.WAV
    idempotency_key: str | None = Field(default=None, max_length=128)

    @model_validator(mode="after")
    def validate_stems(self) -> SeparationRequest:
        allowed = set(STEM_MODEL_STEMS[self.model])
        if self.stems is None:
            self.stems = list(STEM_MODEL_STEMS[self.model])
            return self
        if not self.stems:
            raise ValueError("stems must not be empty")
        if len(set(self.stems)) != len(self.stems):
            raise ValueError("stems must not contain duplicates")
        invalid = [stem.value for stem in self.stems if stem not in allowed]
        if invalid:
            raise ValueError(f"model {self.model.value} does not produce: {', '.join(invalid)}")
        return self


class StemAsset(BaseModel):
    """Resultado de un stem individual producido por el worker."""

    model_config = ConfigDict(extra="forbid")

    stem: StemName
    path: str = Field(min_length=1)
    size_bytes: int = Field(ge=0)
    content_type: str = Field(min_length=1)
    checksum_sha256: str | None = Field(default=None, pattern=r"^[a-fA-F0-9]{64}$")


class SeparationResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    job_id: str
    model: StemModel
    format: StemFormat
    stems: dict[StemName, StemAsset]
    duration_s: float = Field(ge=0)
    sample_rate: int = Field(gt=0)
    metadata: dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_result(self) -> SeparationResult:
        if not self.stems:
            raise ValueError("result must contain at least one stem")
        allowed = set(STEM_MODEL_STEMS[self.model])
        for name, asset in self.stems.items():
            if name not in allowed:
                raise ValueError(f"model {self.model.value} does not produce stem {name.value}")
            if asset.stem != name:
                raise ValueError(
                    f"stem key {name.value} does not match asset.stem {asset.stem.value}"
                )
        return self


class ErrorBody(BaseModel):
    code: str
    message: str
    details: dict[str, Any] = Field(default_factory=dict)


class Job(BaseModel):
    job_id: str
    operation: OperationName = "separate"
    status: JobStatus
    model: StemModel
    result: SeparationResult | None = None
    error: ErrorBody | None = None
    created_at: datetime
    updated_at: datetime


class JobAccepted(BaseModel):
    job_id: str
    status: JobStatus
    status_url: str


class Capabilities(BaseModel):
    service: str = "son1kverse-stem-lab"
    models: list[StemModel]
    stems: dict[StemModel, list[StemName]]
    output_formats: list[StemFormat]
    max_concurrency: int = Field(ge=1)


class ServiceHealth(BaseModel):
    status: Literal["ok", "degraded"]
    service: str = "son1kverse-stem-lab"
    version: str
    device: str | None = None
    models_available: list[StemModel] = Field(default_factory=list)
    reason: str | None = None
