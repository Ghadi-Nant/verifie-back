import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private readonly apiKey?: string;
  
  private readonly models = [
    'google/gemma-4-26b-a4b-it:free',     
    'nvidia/nemotron-3.5-super-vl:free',   
    'google/gemma-4-31b-it:free',           
    //'deepseek/deepseek-chat'  // Payant 
  ];

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('GEMINI_API_KEY');

    if (!this.apiKey) {
      throw new Error('OPENROUTER_API_KEY est manquant !');
    }
  }

  async generateText(prompt: string): Promise<string> {
    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://verifie-front-vert.vercel.app/',
          'X-Title': 'VÉRIFIE',
        },
        body: JSON.stringify({
          models: this.models, // fallback
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.2, // pour etre un peu creative
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        this.logger.error(`Erreur OpenRouter (Texte): ${JSON.stringify(errorData)}`);
        throw new Error('Échec de la requête OpenRouter.');
      }

      const data = await response.json();
      this.logger.log(`Réponse texte générée par : ${data.model}`);
      
      const text = data.choices[0]?.message?.content?.trim();
      
      if (!text) {
        throw new Error("OpenRouter n'a retourné aucun contenu.");
      }

      return text;
    } catch (error) {
      this.logger.error(
        "Erreur lors de l'appel à OpenRouter (Texte)",
        error instanceof Error ? error.stack : error,
      );
      throw new InternalServerErrorException(
        "Impossible de réaliser l'analyse IA pour le moment.",
      );
    }
  }

  async analyzeImage(imageBuffer: Buffer, mimeType: string, prompt: string): Promise<string> {
    try {
      const base64Image = imageBuffer.toString('base64');
      const dataUrl = `data:${mimeType};base64,${base64Image}`;

      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://verifie-front-vert.vercel.app/',
          'X-Title': 'VÉRIFIE',
        },
        body: JSON.stringify({
          models: this.models,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: dataUrl } }, // format OpenRouter pour les images
              ],
            },
          ],
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        this.logger.error(`Erreur OpenRouter (Image): ${JSON.stringify(errorData)}`);
        throw new Error('Échec de la requête OpenRouter.');
      }

      const data = await response.json();
      this.logger.log(`Réponse image générée par : ${data.model}`);
      
      const text = data.choices[0]?.message?.content?.trim();
      
      if (!text) {
        throw new Error("OpenRouter n'a retourné aucun contenu.");
      }

      return text;
    } catch (error) {
      this.logger.error(
        "Erreur lors de l'analyse de l'image via OpenRouter",
        error instanceof Error ? error.stack : error,
      );
      throw new InternalServerErrorException(
        "Impossible de réaliser l'analyse de l'image pour le moment.",
      );
    }
  }
}