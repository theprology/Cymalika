# Long tasks and model context

CyMalika keeps your full conversation and tool results on disk. For each model request it fits the instructions, tools, recent evidence and reply allowance into the configured model window. Large results are shortened in the request copy; your saved conversation is not replaced. Missing evidence can be read again.

When a tool catalog is too large, CyMalika lists the available tool names and exposes a selection tool. The model can load whichever permitted tools it needs for the next step. Selecting tools never grants access and does not execute a command. Ask/Plan restrictions and Full access behavior still apply. If the provider rejects a request for exceeding context, CyMalika retries the same task with a smaller request rather than discarding the conversation.

**Settings → Agent controls → Tool rounds** uses **0** for continuing until the model finishes or you press Stop. A positive number is an optional limit you choose. Existing connections migrate to zero once. Failed/malformed calls, rejected actions, genuine blockers and lack of progress are still reported honestly; unlimited rounds do not make a model infallible.

**Model context (tokens)** must reflect the actual model/runtime capacity. There is no preset-only upper ceiling. Increasing this setting cannot manufacture memory or change a provider’s model window. The output field accepts values beyond the old 16K UI ceiling, but the request’s reply allowance must still fit the model window. CyMalika does not download/switch models or provision hardware to change these settings.
