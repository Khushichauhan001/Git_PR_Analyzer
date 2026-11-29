from peft import PeftModel
from transformers import AutoTokenizer, AutoModelForCausalLM
import torch

BASE_MODEL = "microsoft/phi-2"
ADAPTER_PATH = "./models/phi2-pr-explainer"

tokenizer = AutoTokenizer.from_pretrained(BASE_MODEL)

base_model = AutoModelForCausalLM.from_pretrained(
    BASE_MODEL,
    torch_dtype=torch.float16,
    device_map="auto"
)

model = PeftModel.from_pretrained(
    base_model,
    ADAPTER_PATH
)

print("\n========== MODEL ==========")
print(model)
print("===========================\n")

from services.diff_summary import (
    build_prompt,
    clean_model_output,
    finalize_explanation,
    plan_explanation,
)


def generate_explanation(pr_text, title=None, filenames=None):  # title kept for callers; unused
    """Explain the security risk of a PR. Returns (explanation, source).

    source is "phi2" when the fine-tuned model wrote it, or "scan" when it was
    written from the automated diff scan (see services/diff_summary.py for why
    Phi-2 is only used for inputs that resemble its training data).
    """

    plan = plan_explanation(pr_text, filenames)

    if plan.mode != "phi2":
        return finalize_explanation("", plan)

    inputs = tokenizer(
        build_prompt(plan.model_input),
        return_tensors="pt"
    ).to(model.device)

    with torch.no_grad():
        outputs = model.generate(
            **inputs,
            max_new_tokens=120,
            do_sample=False,
            repetition_penalty=1.15,
            no_repeat_ngram_size=4,
            eos_token_id=tokenizer.eos_token_id,
            pad_token_id=tokenizer.eos_token_id,
        )

    # Decode only the newly generated tokens.
    generated = outputs[0][inputs["input_ids"].shape[1]:]
    response = tokenizer.decode(generated, skip_special_tokens=True)

    return finalize_explanation(clean_model_output(response), plan)
