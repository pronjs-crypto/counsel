import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Lazy-initialized Gemini client
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY가 설정되지 않았습니다.');
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// AI High School Guidance API
app.post('/api/gemini/guidance', async (req, res) => {
  try {
    const { highSchoolChoice, studentInterests, academicConcerns } = req.body;

    const ai = getGeminiClient();

    const prompt = `
당신은 중학교 3학년 진학 담당 베테랑 담임교사이자 입시 전문가입니다.
학부모님과 학생이 3학년 2학기 고등학교 진학 상담(일반고 vs 특성화고)을 준비하고 있습니다.

[입력 정보]
- 희망 고등학교 유형: ${highSchoolChoice === 'GENERAL' ? '일반고등학교' : highSchoolChoice === 'VOCATIONAL' ? '특성화고등학교 / 마이스터고' : '미정 (상담을 통해 결정 희망)'}
- 학생 관심 분야/적성: ${studentInterests || '특별히 작성 안됨'}
- 고민 또는 성적/진로 관련 사항: ${academicConcerns || '특별히 작성 안됨'}

[요청 사항]
1. 선택/고민 중인 고등학교 유형(일반고 vs 특성화고)의 장단점 및 핵심 판단 기준을 3-4문장으로 친절하고 명확하게 안내해 주세요.
2. 담임선생님과 20분 진학 상담 시 학부모님이 질문하면 좋을 **핵심 질문 3가지**를 작성해 주세요.
3. 방문 전 준비해야 할 **체크리스트 3가지**를 작성해 주세요.

응답은 반드시 아래 JSON 형식으로 반환해 주세요:
{
  "schoolTypeAnalysis": "분석 및 가이드 내용...",
  "recommendedQuestions": ["질문1", "질문2", "질문3"],
  "keyPreparationChecklist": ["체크1", "체크2", "체크3"]
}
`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const responseText = response.text || '{}';
    const jsonResult = JSON.parse(responseText);

    res.json({ success: true, data: jsonResult });
  } catch (error: any) {
    console.error('Gemini API Error:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'AI 가이드를 생성하는 중 오류가 발생했습니다.',
    });
  }
});

// Serve standalone HTML app file directly
app.get('/counseling_app.html', (req, res) => {
  res.sendFile(path.join(process.cwd(), 'counseling_app.html'));
});

// Health check route
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] 00중학교 진학상담 시스템 서버가 포트 ${PORT}에서 실행 중입니다.`);
  });
}

startServer();
