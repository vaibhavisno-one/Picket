from anthropic import Anthropic

client = Anthropic(api_key="test")

# Prompt style to be migrated
resp = client.messages.create(
    model="claude-2",
    prompt="Hello"
)

# Modern
resp2 = client.messages.create(
    model="claude-3-opus-20240229",
    messages=[{"role": "user", "content": "Hello"}]
)
