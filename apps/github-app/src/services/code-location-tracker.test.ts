import { describe, expect, it } from "vitest";
import { CodeLocationTracker } from "./code-location-tracker.js";
import * as fs from "fs";
import * as path from "path";

describe("CodeLocationTracker - TS/JS Analyzer", () => {
  it("Test 1: should detect a basic OpenAI call", () => {
    const code = `
      import { OpenAI } from "openai";
      const client = new OpenAI();
      await client.chat.completions.create({
        model: "gpt-4o",
        messages: [{ role: "user", content: "hello" }]
      });
    `;

    const results = CodeLocationTracker.scanJS("src/aiService.ts", code);

    expect(results).toHaveLength(1);
    expect(results[0].vendor).toBe("openai");
    expect(results[0].symbolPath).toBe("OpenAI.chat.completions.create");
    expect(results[0].callSignature.model).toBe("gpt-4o");
    expect(results[0].callSignature.messages).toHaveLength(1);
  });

  it("Test 2: should resolve an aliased import", () => {
    const code = `
      import { OpenAI as AIClient } from "openai";
      const client = new AIClient();
      await client.chat.completions.create({
        model: "gpt-4o"
      });
    `;

    const results = CodeLocationTracker.scanJS("src/aiService.ts", code);

    expect(results).toHaveLength(1);
    expect(results[0].vendor).toBe("openai");
    expect(results[0].symbolPath).toBe("OpenAI.chat.completions.create");
  });

  it("Test 3: should capture multiple call sites in a single file", () => {
    const code = `
      import { OpenAI } from "openai";
      const client = new OpenAI();
      await client.chat.completions.create({ model: "gpt-4o" });
      await client.chat.completions.create({ model: "o1-preview" });
    `;

    const results = CodeLocationTracker.scanJS("src/aiService.ts", code);

    expect(results).toHaveLength(2);
    expect(results[0].symbolPath).toBe("OpenAI.chat.completions.create");
    expect(results[0].callSignature.model).toBe("gpt-4o");
    expect(results[1].symbolPath).toBe("OpenAI.chat.completions.create");
    expect(results[1].callSignature.model).toBe("o1-preview");
  });

  it("Test 5: should not identify non-vendor code", () => {
    const code = `
      import { Helper } from "./utils";
      const helper = new Helper();
      helper.doWork();
    `;

    const results = CodeLocationTracker.scanJS("src/utils.ts", code);
    expect(results).toHaveLength(0);
  });

  it("Test 9: should handle boundary context extraction correctly", () => {
    const code = `import { OpenAI } from "openai";
const client = new OpenAI();
const res = await client.chat.completions.create({ model: "gpt-4" });`;

    const results = CodeLocationTracker.scanJS("src/test.ts", code);
    expect(results).toHaveLength(1);
    expect(results[0].surroundingContext).toContain("client.chat.completions.create");
    expect(results[0].surroundingContext.split("\n")).toHaveLength(3); // boundaries prevent stretching beyond file ends
  });

  it("should detect CommonJS requires", () => {
    const code = `
      const { OpenAI } = require("openai");
      const client = new OpenAI();
      client.chat.completions.create({ model: "gpt-4" });
    `;

    const results = CodeLocationTracker.scanJS("src/common.js", code);
    expect(results).toHaveLength(1);
    expect(results[0].vendor).toBe("openai");
    expect(results[0].symbolPath).toBe("OpenAI.chat.completions.create");
  });

  it("should support Gemini factory functions", () => {
    const code = `
      import { GoogleGenerativeAI } from "@google/generative-ai";
      const ai = new GoogleGenerativeAI("api-key");
      const model = ai.getGenerativeModel({ model: "gemini-1.5" });
      await model.generateContent("hello");
    `;

    const results = CodeLocationTracker.scanJS("src/gemini.ts", code);
    expect(results).toHaveLength(2); // getGenerativeModel and generateContent
    expect(results[0].symbolPath).toBe("GoogleGenerativeAI.getGenerativeModel");
    expect(results[1].symbolPath).toBe("GoogleGenerativeAI.generateContent");
  });
});

describe("CodeLocationTracker - Python Analyzer", () => {
  it("Test 8: should detect OpenAI call in Python", async () => {
    const pythonCode = `
from openai import OpenAI
client = OpenAI()
client.chat.completions.create(
    model="gpt-4o",
    messages=[{"role": "user", "content": "hello"}]
)
    `;
    const tempFile = path.join(process.cwd(), "temp_test_openai.py");
    fs.writeFileSync(tempFile, pythonCode);

    try {
      const results = await CodeLocationTracker.scanPython(tempFile);
      expect(results).toHaveLength(1);
      expect(results[0].vendor).toBe("openai");
      expect(results[0].symbolPath).toBe("OpenAI.chat.completions.create");
      expect(results[0].callSignature.model).toBe("gpt-4o");
    } finally {
      if (fs.existsSync(tempFile)) {
        fs.unlinkSync(tempFile);
      }
    }
  });

  it("should detect Google Gemini usage in Python", async () => {
    const pythonCode = `
import google.generativeai as genai
genai.configure(api_key="API_KEY")
model = genai.GenerativeModel('gemini-1.5-flash')
response = model.generate_content("hello")
    `;
    const tempFile = path.join(process.cwd(), "temp_test_gemini.py");
    fs.writeFileSync(tempFile, pythonCode);

    try {
      const results = await CodeLocationTracker.scanPython(tempFile);
      expect(results).toHaveLength(3);
      expect(results[0].symbolPath).toBe("GoogleGenerativeAI.configure");
      expect(results[1].symbolPath).toBe("GoogleGenerativeAI.GenerativeModel");
      expect(results[2].symbolPath).toBe("GoogleGenerativeAI.generate_content");
    } finally {
      if (fs.existsSync(tempFile)) {
        fs.unlinkSync(tempFile);
      }
    }
  });
});
