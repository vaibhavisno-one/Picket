import google.generativeai as genai

genai.configure(api_key="test")
model = genai.GenerativeModel("gemini-1.5-flash")

response = model.generate_content("Hello world")
print(response.text)
