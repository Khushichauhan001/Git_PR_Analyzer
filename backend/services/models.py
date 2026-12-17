"""Load CodeBERT and Phi-2 in the background so the API starts immediately.

Importing services.classifier / services.explanation loads the models, which
takes minutes. Doing that at startup blocked every endpoint (history, GitHub)
until loading finished. Now a background thread imports them and /predict
waits for them only when it actually needs them.
"""

import logging
import threading

logger = logging.getLogger(__name__)

_ready = threading.Event()
_error: list[BaseException] = []


def _load():
    try:
        import services.classifier  # noqa: F401  (loads CodeBERT)
        import services.explanation  # noqa: F401  (loads Phi-2 + LoRA adapter)
    except BaseException as exc:  # keep the API up; report on /predict
        logger.exception("Model loading failed")
        _error.append(exc)
    finally:
        _ready.set()


def start_loading():
    if not getattr(start_loading, "started", False):
        start_loading.started = True
        threading.Thread(target=_load, name="model-loader", daemon=True).start()


def models_ready() -> bool:
    return _ready.is_set() and not _error


def get_models():
    """Return (predict_pr, generate_explanation), waiting for loading to finish."""
    start_loading()
    _ready.wait()
    if _error:
        raise RuntimeError(f"AI models failed to load: {_error[0]}")
    from services.classifier import predict_pr
    from services.explanation import generate_explanation
    return predict_pr, generate_explanation
