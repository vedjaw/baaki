# Compare models, with and without Baaki

One script runs the same 156 invented cases on any model. It asks each model twice:

- **Without Baaki:** the model gets the facts and the rules, and decides everything itself.
- **With Baaki:** the model only reads the documents. Baaki's code does the sums, checks and next step.

Nothing in `tests/eval` is changed. The cases, prompts and scoring are reused from there.

## Three steps

Run these from the `04-prototype` folder.

1. **Claude models** use the Claude Code sign-in already on this computer.

```bash
node --import tsx tests/model-comparison/compare.ts ask claude claude-haiku-5-5
```

2. **Other models** need your own key. Set it in your own terminal, never in a file or a chat.

| Service | Key name | Example model |
|---|---|---|
| `gemini` | `GEMINI_API_KEY` | `gemini-3.8-flash` |
| `openrouter` | `OPENROUTER_API_KEY` | `google/gemma-4-31b-it:free` |
| `mistral` | `MISTRAL_API_KEY` | Check the name in your Mistral account. Its API is not free |

```bash
node --import tsx tests/model-comparison/compare.ts ask openrouter google/gemma-4-31b-it:free 2
```

The number at the end is how many calls run at once. Use 1 or 2 for free models.

3. **Make the report.** It writes `results/comparison.md` and `results/comparison.csv`.

```bash
node --import tsx tests/model-comparison/compare.ts report
```

## Use your own harder cases

1. Save each JSON file in `harder-cases`. Any file name ending in `.json` works.
2. Check the files. This calls no model.

```bash
node --import tsx tests/model-comparison/compare.ts check --hard
```

3. Add `--hard` to the same lines as above. Results go to `results-hard`, apart from the first 156 cases.

```bash
node --import tsx tests/model-comparison/compare.ts ask claude claude-haiku-5-5 --hard
```

```bash
node --import tsx tests/model-comparison/compare.ts report --hard
```

The checker tests every sum, quote and rule. It leaves out a case with a mistake and says why. If only the next step or the amount to ask for is wrong, it uses the rules and lists the change. It cannot judge whether the wording is fair, so read some cases yourself. Add all files and fix problems **before** asking any model.

## Good to know

- One full model run is 303 calls. A free OpenRouter account allows 50 a day. When the limit is reached the script stops. Run the same line the next day and it carries on.
- An answer in the wrong form is tried twice, as in the product. With Baaki, keyword rules then take over. Without Baaki, it counts as wrong.
- A lost connection is never counted as a wrong answer. It is asked again next time.
- Free services may use what you send to improve their models. These cases are invented. Never send real client data.
