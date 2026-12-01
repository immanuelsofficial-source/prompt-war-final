import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json({ limit: '128kb' }));

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req, res) => {
  const apiKeyConfigured = Boolean(
    process.env.GEMINI_API_KEY?.trim() &&
      process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
  );
  res.json({ ok: true, apiKeyConfigured });
});

app.post('/api/commander', async (req, res) => {
  try {
    const body = req.body as {
      question?: unknown;
      mode?: unknown;
      missionContext?: unknown;
    };

    const mode = body.mode === 'briefing' ? 'briefing' : 'qa';
    const rawQuestion =
      typeof body.question === 'string' ? body.question.trim() : '';

    if (!rawQuestion || rawQuestion.length > 1200) {
      res.status(400).json({
        error:
          'Please provide a concise operational question between 1 and 1,200 characters.',
      });
      return;
    }

    if (
      !body.missionContext ||
      typeof body.missionContext !== 'object' ||
      Array.isArray(body.missionContext)
    ) {
      res.status(400).json({
        error: 'Live mission context payload is required for grounded commander responses.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in AI Studio Secrets to enable Live Gemini AI Commander briefings.',
      });
      return;
    }

    // Bound serialized context cleanly for fast, grounded inference
    const serializedContext = JSON.stringify(body.missionContext).slice(0, 24000);

    const systemInstruction = [
      'You are the DRISHTI-EO Tactical Mission Commander AI aligned with ISRO Disaster Management Support Programme (DMSP) and NDRF emergency operations.',
      'Answer strictly using the provided LIVE MISSION TELEMETRY JSON. Cite exact sector codes, road IDs, georeferencing MPE/RMSE meters, detected person counts, route distances, ETAs, custom hazard pins, and resource unit counts from the telemetry.',
      'Do not invent roads, facilities, or detections that are not in the JSON.',
      mode === 'briefing'
        ? 'Format your response as a concise, structured executive tactical briefing with clear uppercase section headers (SITUATION, LIFE-SAFETY PRIORITIES, ROUTE & HAZARD CONSTRAINTS, RECOMMENDED DISPATCH) and short scannable bullet points.'
        : 'Keep answers direct, tactical, and concise (3–6 short paragraphs or crisp bullets). Highlight actionable trade-offs and immediate next steps for the operator.',
    ].join(' ');

    const prompt = [
      'LIVE MISSION TELEMETRY (JSON):',
      serializedContext,
      '',
      mode === 'briefing'
        ? `BRIEFING DIRECTIVE: ${rawQuestion}`
        : `OPERATOR QUESTION: ${rawQuestion}`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
      },
    });

    const answer = response.text?.trim();
    if (!answer) {
      res.status(502).json({
        error: 'Gemini returned an empty response. Please try asking again.',
      });
      return;
    }

    res.json({
      answer,
      model: 'gemini-4-hydrogen',
      generatedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unexpected Gemini API error.';
    console.error('[POST /api/commander] Error:', message);
    res.status(502).json({
      error: `Gemini AI Commander request failed: ${message}`,
    });
  }
});

async function startServer() {
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DRISHTI-EO server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DRISHTI-EO server:', err);
  process.exit(1);
});
