from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.schemas import (
    FOUR_STEM_NAMES,
    SIX_STEM_NAMES,
    WORKER_JOB_STATUSES,
    Job,
    SeparationRequest,
    SeparationResult,
    StemAsset,
    StemModel,
    StemName,
)


def request(model: str = "htdemucs", **overrides: object) -> SeparationRequest:
    payload: dict[str, object] = {
        "job_id": "stem_job_1",
        "source_audio_path": "/worker/input/source.wav",
        "model": model,
    }
    payload.update(overrides)
    return SeparationRequest(**payload)


def test_htdemucs_defaults_to_four_stems() -> None:
    parsed = request()
    assert parsed.stems == list(FOUR_STEM_NAMES)


def test_htdemucs_6s_defaults_to_six_stems() -> None:
    parsed = request("htdemucs_6s")
    assert parsed.stems == list(SIX_STEM_NAMES)


def test_six_stem_model_accepts_guitar_and_piano_subset() -> None:
    parsed = request("htdemucs_6s", stems=["guitar", "piano"])
    assert parsed.stems == [StemName.GUITAR, StemName.PIANO]


def test_four_stem_model_rejects_guitar() -> None:
    with pytest.raises(ValidationError, match="does not produce"):
        request("htdemucs", stems=["vocals", "guitar"])


def test_rejects_duplicate_stems() -> None:
    with pytest.raises(ValidationError, match="duplicates"):
        request("htdemucs", stems=["vocals", "vocals"])


def test_empty_stem_list_is_rejected() -> None:
    with pytest.raises(ValidationError, match="must not be empty"):
        request("htdemucs", stems=[])


def test_omitted_stems_defaults_to_model_stems() -> None:
    parsed = request("htdemucs", stems=None)
    assert parsed.stems == list(FOUR_STEM_NAMES)


def test_rejects_unknown_fields() -> None:
    with pytest.raises(ValidationError, match="extra_forbidden"):
        request(engine="ace-step")


def test_result_rejects_stem_not_produced_by_model() -> None:
    with pytest.raises(ValidationError, match="does not produce stem"):
        SeparationResult(
            job_id="stem_job_1",
            model=StemModel.HTDEMUCS,
            format="wav",
            stems={
                "guitar": StemAsset(
                    stem=StemName.GUITAR,
                    path="/worker/output/guitar.wav",
                    size_bytes=10,
                    content_type="audio/wav",
                )
            },
            duration_s=12.0,
            sample_rate=44_100,
        )


def test_result_accepts_consistent_assets() -> None:
    parsed = SeparationResult(
        job_id="stem_job_1",
        model=StemModel.HTDEMUCS_6S,
        format="wav",
        stems={
            "vocals": StemAsset(
                stem=StemName.VOCALS,
                path="/worker/output/vocals.wav",
                size_bytes=10,
                content_type="audio/wav",
                checksum_sha256="a" * 64,
            )
        },
        duration_s=12.0,
        sample_rate=44_100,
    )
    assert parsed.stems[StemName.VOCALS].size_bytes == 10


def test_result_rejects_invalid_checksum() -> None:
    with pytest.raises(ValidationError, match="checksum_sha256"):
        StemAsset(
            stem=StemName.VOCALS,
            path="/worker/output/vocals.wav",
            size_bytes=10,
            content_type="audio/wav",
            checksum_sha256="not-a-sha256",
        )


def test_checksum_accepts_uppercase_hex() -> None:
    asset = StemAsset(
        stem=StemName.VOCALS,
        path="/worker/output/vocals.wav",
        size_bytes=10,
        content_type="audio/wav",
        checksum_sha256="A" * 64,
    )
    assert asset.checksum_sha256 == "A" * 64


def test_worker_status_contract_matches_shared_types() -> None:
    assert {status.value for status in WORKER_JOB_STATUSES} == {
        "queued",
        "running",
        "succeeded",
        "failed",
        "cancelled",
    }


def test_job_rejects_unknown_status() -> None:
    with pytest.raises(ValidationError, match="status"):
        Job(
            job_id="stem_job_1",
            status="persisting",
            model=StemModel.HTDEMUCS,
            created_at="2026-01-01T00:00:00Z",
            updated_at="2026-01-01T00:00:00Z",
        )
