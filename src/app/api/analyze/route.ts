import { NextRequest, NextResponse } from "next/server";

const PROMPT = `
Analyze this photograph and return a JSON object with:
"tags": 14 to 16 concise, lowercase, hyphenated tags covering:
  - genre/subject (e.g. portrait, street, graduation, urban)
  - location/setting (e.g. beach, city, forest, studio, home, indoor)
  - time of day (e.g. golden-hour, blue-hour, daylight, overcast, night)
  - camera angle or shot type (e.g. eye-level, low-angle, high-angle, close-up, medium-shot, wide-shot)
  - mood/style (e.g. moody, candid, editorial)
  - composition (e.g. rule-of-thirds, leading-lines, symmetry, minimalism)
  - gender/group (e.g. male, female, group, couple)
  - poses (e.g. action, still, candid, posed)
  - props used (e.g. sunglasses, hat, bicycle, umbrella)
  Only include tags clearly supported by visual evidence. Do not guess exact flash setups if lighting looks purely ambient.
`.trim();

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    tags: {
      type: "array",
      items: { type: "string" },
    },
  },
  required: ["tags"],
};

function normalizeTags(rawTags: unknown): string[] {
  if (!Array.isArray(rawTags)) return [];

  return [
    ...new Set(
      rawTags
        .map((t) =>
          String(t)
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
        )
        .filter(Boolean)
    ),
  ];
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("image");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please provide an image file under the 'image' field." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const base64Image = Buffer.from(arrayBuffer).toString("base64");

    const ollamaBaseUrl = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
    const model = process.env.OLLAMA_MODEL || "gemma3:4b";

    const ollamaRes = await fetch(`${ollamaBaseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt: PROMPT,
        images: [base64Image],
        stream: false,
        format: RESPONSE_SCHEMA,
        options: {
          temperature: 0.2,
        },
      }),
    });

    if (!ollamaRes.ok) {
      const errBody = await ollamaRes.text();
      return NextResponse.json(
        { error: `Ollama returned ${ollamaRes.status}: ${errBody}` },
        { status: 502 }
      );
    }

    const data = await ollamaRes.json();
    const parsed = JSON.parse(data.response || "{}");
    const tags = normalizeTags(parsed.tags);

    return NextResponse.json({ tags, model });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    const isConnectionRefused =
      message.includes("ECONNREFUSED") || message.includes("fetch failed");

    return NextResponse.json(
      {
        error: isConnectionRefused
          ? "Could not reach local Ollama. Make sure Ollama is running on http://localhost:11434."
          : message,
      },
      { status: isConnectionRefused ? 503 : 500 }
    );
  }
}