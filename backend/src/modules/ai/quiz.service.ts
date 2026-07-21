import { prisma } from '../../lib/prisma.js';
import { getStoredConfiguration } from './ai.service.js';

type QuizQuestion = {
  type: 'multiple_choice' | 'true_false' | 'fill_blank'; question: string; options?: string[];
  answer: string; explanation: string; knowledgePoints: string[];
};

const urls = { deepseek: 'https://api.deepseek.com', mimo: 'https://api.xiaomimimo.com/v1' };
const runningJobs = new Set<string>();
const maxArticleCharacters = 40_000;

function parseQuestions(raw: string): QuizQuestion[] {
  const text = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const parsed = JSON.parse(text) as unknown;
  const items = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' ? (parsed as { questions?: unknown }).questions : undefined;
  if (!Array.isArray(items) || items.length === 0) throw new Error('模型未返回有效题目。');
  const types = new Set(['multiple_choice', 'true_false', 'fill_blank']);
  const valid = items.every((item): item is QuizQuestion => {
    if (!item || typeof item !== 'object') return false;
    const question = item as Partial<QuizQuestion>;
    if (!types.has(question.type ?? '') || typeof question.question !== 'string' || typeof question.answer !== 'string' || typeof question.explanation !== 'string' || !Array.isArray(question.knowledgePoints) || !question.knowledgePoints.every((point) => typeof point === 'string')) return false;
    return question.type !== 'multiple_choice' || (Array.isArray(question.options) && question.options.length === 4 && question.options.every((option) => typeof option === 'string'));
  });
  if (!valid) throw new Error('模型返回的题目结构不完整。');
  return items;
}

function questionCount(difficulty: string): number {
  return difficulty === 'advanced' ? 7 : difficulty === 'intermediate' ? 6 : 5;
}

async function generateQuestions(config: NonNullable<Awaited<ReturnType<typeof getStoredConfiguration>>>, articleText: string, difficulty: string): Promise<QuizQuestion[]> {
  const prompt = `You generate English reading-comprehension quizzes. Return JSON only, with no markdown. Return this exact object shape: {"questions":[...]}. Generate ${questionCount(difficulty)} questions answerable solely from the article. Include at least 2 multiple_choice questions, 1 true_false question, and 1 fill_blank question. Each multiple_choice question must contain exactly four options prefixed A. through D. Add one to three knowledgePoints to every question, selected only from: vocabulary_context, detail_location, main_idea, inference, tense, grammar_structure. Question schema: {"type":"multiple_choice"|"true_false"|"fill_blank","question":"...","options":["A. ...","B. ...","C. ...","D. ..."],"answer":"...","explanation":"...","knowledgePoints":["..."]}.`;
  const request = async (retry: boolean) => {
    const response = await fetch(`${urls[config.provider]}/chat/completions`, {
      method: 'POST', headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: config.model, messages: [{ role: 'system', content: retry ? `${prompt} Your previous response was invalid. Return a complete, compact JSON object only.` : prompt }, { role: 'user', content: `Article:\n${articleText}` }], temperature: 0.3, ...(config.provider === 'mimo' ? { max_completion_tokens: 4096 } : { max_tokens: 4096 }), stream: false }), signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`AI 服务请求失败（HTTP ${response.status}）。`);
    const payload = await response.json() as { choices?: Array<{ message?: { content?: unknown } }> };
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('模型未返回有效内容。');
    return content;
  };
  try { return parseQuestions(await request(false)); } catch (error) {
    if (error instanceof SyntaxError || (error instanceof Error && error.message === '模型返回的题目结构不完整。')) return parseQuestions(await request(true));
    throw error;
  }
}

export function startQuizGenerationJob(jobId: string): void {
  if (runningJobs.has(jobId)) return;
  runningJobs.add(jobId);
  void processQuizGenerationJob(jobId).finally(() => runningJobs.delete(jobId));
}

async function processQuizGenerationJob(jobId: string): Promise<void> {
  try {
    const job = await prisma.quizGenerationJob.findUnique({ where: { id: jobId }, include: { article: true } });
    if (!job || !['pending', 'processing'].includes(job.status)) return;
    await prisma.quizGenerationJob.update({ where: { id: job.id }, data: { status: 'processing', error: null } });
    const config = await getStoredConfiguration(job.userId);
    if (!config) throw new Error('请先在 AI 设置中保存可用的厂商、模型和 API Key。');
    const articleText = Array.isArray(job.article.content) ? job.article.content.flatMap((block) => block && typeof block === 'object' && 'en' in block && typeof (block as { en?: unknown }).en === 'string' ? [(block as { en: string }).en] : []).join('\n\n') : '';
    if (!articleText) throw new Error('文章内容无效。');
    if (articleText.length > maxArticleCharacters) throw new Error('文章内容过长，暂时无法出题。');
    const questions = await generateQuestions(config, articleText, job.article.difficulty);
    await prisma.$transaction([
      ...questions.map((question) => prisma.articleQuestion.create({ data: { articleId: job.articleId, createdByUserId: job.userId, generationJobId: job.id, type: question.type, stem: question.question, options: question.options, correctAnswer: question.answer, explanation: question.explanation, knowledgePoints: question.knowledgePoints } })),
      prisma.quizGenerationJob.update({ where: { id: job.id }, data: { status: 'ready', completedAt: new Date() } }),
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI 服务暂时不可用。';
    console.error('Quiz generation job failed', { jobId, message });
    await prisma.quizGenerationJob.update({ where: { id: jobId }, data: { status: 'failed', error: message } }).catch(() => undefined);
  }
}
