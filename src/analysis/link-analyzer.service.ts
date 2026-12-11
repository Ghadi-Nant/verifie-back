import { Injectable } from '@nestjs/common';
import { checkUrls } from '@farksecurity/phish-signals';

export interface LinkAnalysis {
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  summary: string;
  observations: string[];
  actions: string[];
  thingsToAvoid: string[];
}

@Injectable()
export class LinkAnalyzerService {
  
  /* Liste des marques critiques ciblées en Afrique de l'Ouest
  private readonly trustedBrands = [
    'wave', 'orange', 'mtn', 'moov', 'ecobank', 'societegenerale', 'uba', 
    'whatsapp', 'facebook', 'google', 'paypal', 'amazon', 'netflix'
  ];*/

  analyze(urlString: string): LinkAnalysis {
    let url: URL;
    try {
      url = new URL(urlString.trim());
    } catch {
      // Si l'URL est complètement malformée
      return {
        riskLevel: 'HIGH',
        confidence: 'HIGH',
        summary: "L'adresse fournie n'est pas un lien valide.",
        observations: ["Le format de l'URL est incorrect."],
        actions: ["Vérifiez l'adresse avant de cliquer."],
        thingsToAvoid: ["Ne pas copier-coller des liens incomplets."]
      };
    }

    const observations: string[] = [];
    const actions: string[] = [];
    const thingsToAvoid: string[] = [];
    let riskScore = 0;

    const hostname = url.hostname.toLowerCase();
    
    
   // 1. Vérification HTTPS
    if (url.protocol === 'https:') {
      observations.push('Le lien utilise HTTPS, mais cela ne garantit pas son authenticité.');
    } else {
      observations.push('Le lien utilise HTTP et non HTTPS (connexion non sécurisée).');
      riskScore += 2;
    }

    // 2. Adresse IP
    const isIpAddress = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname);
    if (isIpAddress) {
      observations.push("Le lien utilise une adresse IP brute au lieu d’un nom de domaine.");
      riskScore += 3;
    }

    // 3. Punycode (Caractères internationaux)
    if (hostname.includes('xn--')) {
      observations.push('Le domaine contient des caractères internationaux (Punycode) pouvant masquer une imitation.');
      riskScore += 2;
    }


    // 4. DÉTECTION TYPOSQUATTING AVEC LA LIBRAIRIE
    try {
      const [typosquatResult] = checkUrls([urlString]);
      if (typosquatResult && (typosquatResult.risk === 'malicious' || typosquatResult.risk === 'suspicious')) {
        observations.push(`Alerte : Le domaine imite une marque connue (${typosquatResult.detail}).`);
        riskScore += 5;
      }
    } catch (error) {
      // En cas d'erreur de la librairie, on ne bloque pas l'analyse
      console.error('Erreur phish-signals:', error);
    }

    // 5. Termes suspects dans l'URL
    const suspiciousTerms = ['login', 'verify', 'secure', 'account', 'password', 'payment', 'wallet', 'confirm', 'update', 'urgent'];
    const urlText = url.toString().toLowerCase();
    const detectedTerms = suspiciousTerms.filter((term) => urlText.includes(term));

    if (detectedTerms.length > 0) {
      observations.push(`L'URL contient des termes associés à des formulaires sensibles : ${detectedTerms.join(', ')}.`);
      riskScore += Math.min(detectedTerms.length, 3);
    }

    if (detectedTerms.length > 0) {
      observations.push(`L'URL contient des termes associés à des formulaires sensibles : ${detectedTerms.join(', ')}.`);
      riskScore += Math.min(detectedTerms.length, 3);
    }

   // Calcul du résultat final
    let riskLevel: LinkAnalysis['riskLevel'];
    let confidence: LinkAnalysis['confidence'];

    if (riskScore >= 5) {
      riskLevel = 'HIGH';
      confidence = 'HIGH';
      actions.push('Ne pas ouvrir le lien.');
      actions.push('Accéder au service concerné en tapant son adresse officielle vous-même.');
      thingsToAvoid.push('Ne jamais saisir vos identifiants ou codes Mobile Money sur ce lien.');
    } else if (riskScore >= 2) {
      riskLevel = 'MEDIUM';
      confidence = 'MEDIUM';
      actions.push('Vérifier le domaine directement depuis une source officielle.');
      thingsToAvoid.push('Ne pas se fier uniquement à la présence du cadenas HTTPS.');
    } else {
      riskLevel = 'LOW';
      confidence = 'MEDIUM';
      actions.push('Vérifier que le domaine correspond bien au site officiel attendu.');
    }

    const summary = riskLevel === 'HIGH' 
      ? 'Ce lien présente des signaux forts de tentative de phishing ou d\'imitation.' 
      : riskLevel === 'MEDIUM'
        ? 'Le lien présente certains signaux nécessitant de la prudence.'
        : "Aucun signal fortement suspect n'a été détecté.";

    return {
      riskLevel,
      confidence,
      summary,
      observations: observations.slice(0, 5),
      actions: actions.slice(0, 3),
      thingsToAvoid: thingsToAvoid.slice(0, 2),
    };
  }
}