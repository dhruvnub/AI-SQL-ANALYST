import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GroqProvider } from '../ai/providers/groqProvider';
import { buildQueryPlanPrompt, createQueryPlanWithAI } from '../ai/queryPlanner';
import { TableSchema } from '../data/dataTypes';

describe('Groq Provider & AI Layer Architecture Test Suite', () => {
  let groq: GroqProvider;
  const originalFetch = global.fetch;

  const sampleSchema: TableSchema = {
    name: 'sales_records',
    originalName: '100_Sales_Records.csv',
    rowCount: 100,
    columnCount: 4,
    primaryKeys: ['order_id'],
    foreignKeys: [],
    columns: [
      { name: 'region', originalName: 'Region', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 7, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Europe', 'Asia'] },
      { name: 'item_type', originalName: 'Item Type', sqliteType: 'TEXT', inferredType: 'TEXT', nullable: false, nullPercentage: 0, uniqueCount: 12, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: ['Cosmetics', 'Clothes'] },
      { name: 'total_revenue', originalName: 'Total Revenue', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 100, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [50000.0] },
      { name: 'total_profit', originalName: 'Total Profit', sqliteType: 'REAL', inferredType: 'REAL', nullable: false, nullPercentage: 0, uniqueCount: 100, totalCount: 100, isPrimaryKeyCandidate: false, isForeignKeyCandidate: false, sampleValues: [25000.0] },
    ],
  };

  beforeEach(() => {
    groq = new GroqProvider();
    groq.setApiKey('gsk_test_mock_key_1234567890');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    groq.setApiKey(null);
  });

  // -------------------------------------------------------------
  // 1. Groq Provider Initialization & Default Configuration
  // -------------------------------------------------------------
  it('1. Initializes with Groq defaults and openai/gpt-oss-120b as primary model', () => {
    expect(groq.providerType).toBe('groq');
    expect(groq.defaultModel).toBe('openai/gpt-oss-120b');
    expect(groq.getSelectedModel()).toBe('openai/gpt-oss-120b');
    expect(groq.hasApiKey()).toBe(true);
    expect(groq.getMaskedApiKey()).toContain('gsk_••••••••');
  });

  // -------------------------------------------------------------
  // 2. API Request Construction
  // -------------------------------------------------------------
  it('2. Constructs OpenAI-compatible request payload to api.groq.com', async () => {
    let capturedUrl = '';
    let capturedHeaders: any = {};
    let capturedBody: any = {};

    global.fetch = vi.fn().mockImplementation(async (url: string, init: any) => {
      capturedUrl = url;
      capturedHeaders = init.headers;
      capturedBody = JSON.parse(init.body);
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '{"intent":"ranking"}' } }],
          model: 'openai/gpt-oss-120b',
        }),
      };
    });

    const res = await groq.chatCompletion([
      { role: 'user', content: 'What is total revenue?' },
    ], { responseFormat: { type: 'json_object' } });

    expect(capturedUrl).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(capturedHeaders['Authorization']).toBe('Bearer gsk_test_mock_key_1234567890');
    expect(capturedBody.model).toBe('openai/gpt-oss-120b');
    expect(capturedBody.response_format).toEqual({ type: 'json_object' });
    expect(res.content).toBe('{"intent":"ranking"}');
  });

  // -------------------------------------------------------------
  // 3. Model Selection
  // -------------------------------------------------------------
  it('3. Supports valid Groq models and ignores unsupported models', () => {
    const supported = groq.getSupportedModels();
    expect(supported.some((m) => m.id === 'openai/gpt-oss-120b')).toBe(true);
    expect(supported.some((m) => m.id === 'llama-3.3-70b-versatile')).toBe(true);

    groq.setSelectedModel('llama-3.3-70b-versatile');
    expect(groq.getSelectedModel()).toBe('llama-3.3-70b-versatile');

    // Attempting to set an invalid/unsupported model is ignored
    groq.setSelectedModel('claude-3.5-sonnet');
    expect(groq.getSelectedModel()).toBe('llama-3.3-70b-versatile');
  });

  // -------------------------------------------------------------
  // 4. Structured QueryPlan Generation & Parsing
  // -------------------------------------------------------------
  it('4. Parses valid structured QueryPlan JSON returned from Groq', async () => {
    const mockPlan = {
      intent: 'ranking',
      entity: 'item_type',
      tables: ['sales_records'],
      dimensions: [{ field: 'item_type', table: 'sales_records', alias: 'item_type' }],
      metrics: [{ field: 'total_revenue', table: 'sales_records', aggregation: 'SUM', alias: 'total_revenue' }],
      filters: [],
      groupBy: ['item_type'],
      sort: [{ field: 'total_revenue', direction: 'DESC' }],
      explanation: 'Calculates total revenue by item type.',
      chartTypeSuggestion: 'bar',
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify(mockPlan) } }],
        model: 'openai/gpt-oss-120b',
      }),
    });

    const plan = await createQueryPlanWithAI('Show revenue by item type', [sampleSchema], [], groq);

    expect(plan.intent).toBe('ranking');
    expect(plan.dimensions[0].field).toBe('item_type');
    expect(plan.metrics[0].alias).toBe('total_revenue');
    expect(plan.generatedBy).toBe('groq');
  });

  // -------------------------------------------------------------
  // 5. Malformed Response Handling (Safe Fallback)
  // -------------------------------------------------------------
  it('5. Handles malformed JSON response safely and falls back without throwing', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'Here is your SQL: SELECT * FROM table;' } }],
        model: 'openai/gpt-oss-120b',
      }),
    });

    const plan = await createQueryPlanWithAI('What is total revenue?', [sampleSchema], [], groq);

    expect(plan).toBeDefined();
    expect(plan.generatedBy).toBe('fallback');
    expect(plan.metrics.some((m) => m.alias === 'total_revenue')).toBe(true);
  });

  // -------------------------------------------------------------
  // 6. Invalid API Key (401) Handling
  // -------------------------------------------------------------
  it('6. Handles 401 Authentication failure with descriptive error message', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: async () => ({ error: { message: 'Invalid API Key provided.' } }),
    });

    await expect(
      groq.chatCompletion([{ role: 'user', content: 'test' }])
    ).rejects.toThrow(/Groq Authentication Failed: Invalid API key/);
  });

  // -------------------------------------------------------------
  // 7. Rate Limit (429) & Retry-After Handling
  // -------------------------------------------------------------
  it('7. Handles 429 Rate Limit with clean error message and retry timing', async () => {
    const headers = new Headers();
    headers.set('retry-after', '15');

    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
      headers,
      json: async () => ({ error: { message: 'Rate limit reached for requests per minute.' } }),
    });

    await expect(
      groq.chatCompletion([{ role: 'user', content: 'test' }])
    ).rejects.toThrow(/Groq Rate Limit Exceeded.*retry in 15s/i);
  });

  // -------------------------------------------------------------
  // 8. Timeout Handling
  // -------------------------------------------------------------
  it('8. Handles request timeout via AbortController', async () => {
    global.fetch = vi.fn().mockImplementation(() => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      return Promise.reject(err);
    });

    await expect(
      groq.chatCompletion([{ role: 'user', content: 'test' }], { timeoutMs: 100 })
    ).rejects.toThrow(/timed out/);
  });

  // -------------------------------------------------------------
  // 9. Provider Unavailable (503 / 500) Handling
  // -------------------------------------------------------------
  it('9. Handles 503 Provider Unavailable gracefully', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
      headers: new Headers(),
      json: async () => ({ error: { message: 'Groq is currently overloaded.' } }),
    });

    await expect(
      groq.chatCompletion([{ role: 'user', content: 'test' }])
    ).rejects.toThrow(/Groq Provider Unavailable/);
  });

  // -------------------------------------------------------------
  // 10. Test Connection Functionality
  // -------------------------------------------------------------
  it('10. testConnection returns success on 200 OK and failure on error', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'OK' } }] }),
    });

    const successRes = await groq.testConnection('gsk_valid_key');
    expect(successRes.success).toBe(true);
    expect(successRes.message).toContain('Successfully connected to Groq API');

    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: async () => ({ error: { message: 'Invalid API Key' } }),
    });

    const failRes = await groq.testConnection('gsk_invalid_key');
    expect(failRes.success).toBe(false);
    expect(failRes.message).toContain('Authentication failed');
  });

  it('keeps provider keys in the instance and excludes row samples from planning prompts', () => {
    expect(new GroqProvider().getApiKey()).toBeNull();
    expect(window.localStorage.getItem('aisql_groq_api_key')).toBeNull();
    const prompt = buildQueryPlanPrompt('Summarize by region', [sampleSchema]);
    expect(prompt).toContain('Summarize by region');
    expect(prompt).toContain('total_revenue');
    expect(prompt).not.toContain('Europe');
    expect(prompt).not.toContain('50000');
  });
});
