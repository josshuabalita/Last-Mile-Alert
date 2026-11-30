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
    await expect(model({}).findUnclear(alert)).resolves.toBeUndefined();

    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it('returns the problems Gemini lists', async () => {
    mockGenerate.mockResolvedValue({ text: '{"problems":["No location"]}' });

    await expect(
      model({ GEMINI_API_KEY: 'test' }).findUnclear(alert),
    ).resolves.toEqual(['No location']);
  });

  it.each(['not json', '{}', '{"problems":[1]}', undefined])(
    'rejects a bad response: %s',
    async (text) => {
      mockGenerate.mockResolvedValue({ text });

      await expect(
        model({ GEMINI_API_KEY: 'test' }).findUnclear(alert),
      ).rejects.toThrow();
    },
  );
});
