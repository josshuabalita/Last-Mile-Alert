import type { ConfigService } from '@nestjs/config';
import type { Alert } from '../../../src/alerts/alert';
import { GeminiModel } from '../../../src/quality/gemini-model';

const mockGenerate = jest.fn();

jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn(() => ({ models: { generateContent: mockGenerate } })),
}));

const alert = { message: 'Fire nearby', guidance: '' } as Alert;

function model(settings: Record<string, string>) {
  return new GeminiModel({
    get: (name: string) => settings[name],
  } as ConfigService);
}

describe('GeminiModel', () => {
  beforeEach(() => mockGenerate.mockReset());

  it('does nothing without an API key', async () => {
    await expect(model({}).review(alert)).resolves.toBeUndefined();

    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it('keeps only the serious problems', async () => {
    mockGenerate.mockResolvedValue({
      text: JSON.stringify({
        problems: [
          { text: 'Unclear place', serious: true },
          { text: 'Wordy', serious: false },
        ],
        hasGuidance: true,
      }),
    });

    await expect(
      model({ GEMINI_API_KEY: 'test' }).review(alert),
    ).resolves.toEqual({ problems: ['Unclear place'], hasGuidance: true });
  });

  it.each([
    'not json',
    '{}',
    '{"problems":[]}',
    '{"problems":[1],"hasGuidance":true}',
    '{"problems":[{"text":"x"}],"hasGuidance":true}',
    undefined,
  ])('rejects a bad response: %s', async (text) => {
    mockGenerate.mockResolvedValue({ text });

    await expect(
      model({ GEMINI_API_KEY: 'test' }).review(alert),
    ).rejects.toThrow();
  });
});
