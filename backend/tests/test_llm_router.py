"""Gemini fallback-model behavior of the LLM router (offline, fake client)."""
from __future__ import annotations

import logging

import pytest
from pydantic import BaseModel

from backend.api.settings import load_api_settings
from backend.engines import llm_router
from backend.engines.llm_router import LLMRouter, LLMRouterError, LLMSettings

KEY = "sk-fake-key-789"


class Reply(BaseModel):
    answer: str


class Client:
    """Fake Gemini client: scripted replies per call; records the model of each call."""

    def __init__(self, *replies: str | Exception) -> None:
        self.replies, self.models_called = list(replies), []
        self.models = self
        self.aio = None

    def generate_content(self, *, model: str, **_kwargs: object) -> object:
        self.models_called.append(model)
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return type("R", (), {"text": reply})()


def api_error(code: int) -> Exception:
    error = type("APIError", (Exception,), {})("boom")
    error.code = code  # type: ignore[attr-defined]
    return error


@pytest.fixture
def sleeps(monkeypatch: pytest.MonkeyPatch) -> list[float]:
    recorded: list[float] = []

    async def fake_sleep(delay: float) -> None:
        recorded.append(delay)

    monkeypatch.setattr(llm_router.asyncio, "sleep", fake_sleep)
    return recorded


def router(monkeypatch: pytest.MonkeyPatch, client: Client, **extra: str) -> LLMRouter:
    monkeypatch.setattr(llm_router, "_make_gemini_client", lambda _settings: client)
    settings = LLMSettings(
        LLM_PROVIDER="gemini", GEMINI_API_KEY=KEY, GEMINI_MODEL="primary", **extra
    )
    return LLMRouter(settings)


async def test_failover_to_fallback_on_503(
    monkeypatch: pytest.MonkeyPatch, sleeps: list[float], caplog: pytest.LogCaptureFixture
) -> None:
    client = Client(api_error(503), api_error(503), '{"answer": "ok"}')
    r = router(monkeypatch, client, GEMINI_FALLBACK_MODELS="fallback")
    with caplog.at_level(logging.WARNING):
        result = await r.generate_structured("SYS-TEXT", "USER-TEXT", Reply)
    assert result == Reply(answer="ok")
    assert client.models_called == ["primary", "primary", "fallback"]
    assert sleeps == [1.0]
    assert "status=503" in caplog.text
    assert not any(leak in caplog.text for leak in (KEY, "SYS-TEXT", "USER-TEXT"))


async def test_all_models_transient_raises_router_error(
    monkeypatch: pytest.MonkeyPatch, sleeps: list[float]
) -> None:
    client = Client(*[api_error(429)] * 4)
    r = router(monkeypatch, client, GEMINI_FALLBACK_MODELS=" fallback , ,primary")
    with pytest.raises(LLMRouterError) as info:
        await r.generate_structured("s", "u", Reply)
    assert info.value.provider == "gemini"
    assert client.models_called == ["primary", "primary", "fallback", "fallback"]


async def test_non_transient_error_does_not_fail_over(
    monkeypatch: pytest.MonkeyPatch, sleeps: list[float]
) -> None:
    client = Client(api_error(400))
    r = router(monkeypatch, client, GEMINI_FALLBACK_MODELS="fallback")
    with pytest.raises(LLMRouterError):
        await r.generate_structured("s", "u", Reply)
    assert client.models_called == ["primary"] and sleeps == []


def test_model_chain_and_api_setting_parsing() -> None:
    assert llm_router._gemini_model_chain("a", " b, ,a,c ,b") == ["a", "b", "c"]
    assert llm_router._gemini_model_chain("a", "") == ["a"]
    assert load_api_settings({}).gemini_fallback_models == ()
    parsed = load_api_settings({"GEMINI_FALLBACK_MODELS": " x, ,y ,"})
    assert parsed.gemini_fallback_models == ("x", "y")
