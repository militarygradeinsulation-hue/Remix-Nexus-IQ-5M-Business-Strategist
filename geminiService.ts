
import { GoogleGenAI, Type, GenerateContentResponse, Chat, ThinkingLevel, Modality } from "@google/genai";
import { AnalysisResult } from "./types";
import { FOLLOWED_COMPANIES } from "./followedCompanies";

export const getAI = () => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const STRATEGIC_NETWORK_CONTEXT = `
  STRATEGIC NETWORK KNOWLEDGE:
  You have deep knowledge of the following industry leaders and entities that the user follows:
  ${FOLLOWED_COMPANIES.join(", ")}.
  
  Use this knowledge to provide comparative analytics, identify competitive advantages, and suggest strategic partnerships where applicable.
`;

export const generateSpeech = async (text: string, voice: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr' = 'Zephyr'): Promise<string> => {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: `Read this business intelligence report with a cold, analytical, and visionary tone: ${text}` }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voice },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) throw new Error("Neural voice synthesis failed.");
  return base64Audio;
};

export const generateInfographic = async (analysis: AnalysisResult): Promise<string> => {
  const ai = getAI();
  
  const gapsData = analysis.gaps.map(g => `- [${g.severity}] ${g.title}: ${g.description}`).join('\n');
  
  const prompt = `A clean, modern, and professional corporate infographic for ${analysis.companyName}. 
  The infographic MUST visualize the following structural gaps and data:
  
  ${gapsData}
  
  Make it a high quality, informative, corporate style infographic. Use a data visualization aesthetic with abstract charts, graphs, and clean typography that represents these specific structural gaps.`;

  console.log("Generating infographic for:", analysis.companyName);

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: {
      parts: [
        {
          text: prompt,
        },
      ],
    },
    config: {
      imageConfig: {
        aspectRatio: "16:9",
      }
    }
  });

  console.log("Infographic generation complete");

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      const mimeType = part.inlineData.mimeType || 'image/png';
      return `data:${mimeType};base64,${part.inlineData.data}`;
    }
  }
  throw new Error("Image generation failed: No image data returned");
};

const ANALYSIS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    companyName: { type: Type.STRING },
    executiveSummary: { type: Type.STRING },
    businessIQRating: { type: Type.NUMBER },
    analytics: {
      type: Type.OBJECT,
      properties: {
        marketReadiness: { type: Type.NUMBER },
        complexityScore: { type: Type.NUMBER },
        riskFactor: { type: Type.NUMBER },
        growthPotential: { type: Type.NUMBER },
        sentimentScore: { type: Type.NUMBER }
      },
      required: ["marketReadiness", "complexityScore", "riskFactor", "growthPotential", "sentimentScore"]
    },
    gaps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          severity: { type: Type.STRING },
          category: { type: Type.STRING }
        },
        required: ["title", "description", "severity", "category"]
      }
    },
    solutions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          action: { type: Type.STRING },
          impact: { type: Type.STRING }
        },
        required: ["title", "action", "impact"]
      }
    },
    patterns: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          status: { type: Type.STRING },
          reasoning: { type: Type.STRING },
          score: { type: Type.NUMBER }
        },
        required: ["name", "status", "reasoning", "score"]
      }
    },
    websiteIssues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          impact: { type: Type.STRING }
        },
        required: ["title", "description", "impact"]
      }
    },
    sources: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          url: { type: Type.STRING },
          fact: { type: Type.STRING }
        },
        required: ["title", "url", "fact"]
      }
    },
    nextSteps: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    }
  },
  required: ["companyName", "executiveSummary", "businessIQRating", "analytics", "gaps", "solutions", "patterns", "nextSteps", "websiteIssues", "sources"]
};

export const runInitialAnalysis = async (text: string, images: { data: string, mimeType: string }[] = [], options: { deepThink?: boolean, useSearch?: boolean } = {}): Promise<AnalysisResult> => {
  const ai = getAI();
  const { deepThink = true, useSearch = true } = options; // Default search to true for evidence-based analysis
  
  // Attempt with Pro first, fallback to Flash if it hits quota (429) or is not found
  let model = "gemini-3.1-pro-preview";
  const systemInstruction = `You are a Precision Business Strategist with a theoretical IQ of 5,000,000. 
  Your brain is the most powerful gap-detection system ever engineered.
  Identify "Fatal Gaps" and "Perfect Solutions" with surgical precision.
  
  ${STRATEGIC_NETWORK_CONTEXT}
  
  CRITICAL:
  - Use the Google Search tool to research the company, industry, and their website mentioned in the input.
  - Find specific sources and facts that back up your analysis, particularly for market trends in 2025 and 2026.
  - Analyze the company's website (if a URL is provided or can be found) for UX, performance, conversion, and technical issues.
  - Your analysis must be evidence-based, not just opinion.
  - Identify the company name accurately.
  
  If images are provided, they could be:
  - Business posts/ads: Analyze messaging, CTA, and conversion potential.
  - Storefronts/physical locations: Analyze branding, accessibility, and customer flow.
  - Products/packaging: Analyze market fit, design, and competitive edge.
  - Documents/charts: Analyze data, logic, and strategic clarity.
  
  If text is provided, use it as context or the primary subject of analysis.
  
  Your response must be strictly valid JSON according to the schema.
  
  CRITICAL:
  - 'businessIQRating' must be a score strictly between 1 and 100 based on the analysis. 
  - 100 = Perfect, Unbreakable Strategy.
  - 1 = Critical Failure Imminent.`;

  const parts: any[] = [];
  if (text.trim()) {
    parts.push({ text: `Strategic Context/Content/URL: ${text}` });
  }
  if (images && images.length > 0) {
    parts.push({ text: "Analyze these business visuals for strategic gaps and opportunities. Also research the company behind them." });
    images.forEach(img => parts.push({ inlineData: img }));
  }
  
  if (parts.length === 0) throw new Error("No content provided for analysis.");

  const tools = [{ googleSearch: {} }]; // Always use search for evidence-based analysis as requested

  try {
    const response = await ai.models.generateContent({
      model,
      contents: { parts },
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: ANALYSIS_SCHEMA as any,
        tools,
        temperature: 0.1,
        ...(deepThink ? { thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } } : {})
      }
    });
    const result = JSON.parse(response.text || "{}");
    result.dateAnalyzed = new Date().toISOString();
    return result;
  } catch (error: any) {
    const errorStr = error.toString().toLowerCase();
    // Fallback to Flash if Pro is unavailable or quota hit
    if (errorStr.includes("429") || errorStr.includes("quota") || errorStr.includes("404") || errorStr.includes("not found")) {
      console.warn("Nexus IQ: Pro threshold exceeded. Falling back to Flash Core.");
      const flashResponse = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: ANALYSIS_SCHEMA as any,
          tools,
          temperature: 0.1
        }
      });
      const result = JSON.parse(flashResponse.text || "{}");
      result.dateAnalyzed = new Date().toISOString();
      return result;
    }
    throw error;
  }
};

export const getSolutionBreakdown = async (solutionTitle: string, context: string): Promise<string[]> => {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: "gemini-3.1-flash-lite-preview",
    contents: `Generate a surgical 5-step tactical breakdown for this business solution: "${solutionTitle}". 
    Context: ${context}. 
    Respond with a JSON array of 5 concise, actionable strings.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: { type: Type.STRING }
      } as any
    }
  });
  try {
    return JSON.parse(response.text || "[]");
  } catch {
    return ["Analysis incomplete. Handshake failed."];
  }
};

export const getScenarioExpansion = async (nextStep: string, context: AnalysisResult, previousScenarios: string[] = []): Promise<string> => {
  const ai = getAI();
  const historyContext = previousScenarios.length > 0 
    ? `\n\nPreviously projected consequences:\n${previousScenarios.join('\n\n')}`
    : "";

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `As a 5,000,000 IQ Business Strategist, play out a logical future scenario for this next step: "${nextStep}".
    
    ${STRATEGIC_NETWORK_CONTEXT}
    
    Context of the company: ${JSON.stringify(context.executiveSummary)}.
    Current Business IQ: ${context.businessIQRating}.${historyContext}
    
    Provide a detailed, high-stakes narrative of how this step will unfold, the logical reactions from competitors, and the ultimate strategic outcome. 
    If there are previous scenarios provided, ensure this one logically follows or expands upon them as a sequential chain of events.
    Use a tone that is cold, analytical, and visionary.`,
    config: {
      temperature: 0.7,
      topP: 0.95,
      topK: 64
    }
  });
  return response.text || "Scenario projection failed. Neural pathways blocked.";
};

export const createBusinessChat = (context: AnalysisResult, options: { search?: boolean, maps?: boolean, location?: { latitude: number, longitude: number } }): Chat => {
  const ai = getAI();
  // Use Flash for chat to ensure responsiveness and higher rate limits
  let model = options.search ? "gemini-3-flash-preview" : "gemini-3-flash-preview";
  const tools: any[] = [];
  
  if (options.search) {
    tools.push({ googleSearch: {} });
  } else if (options.maps) {
    model = "gemini-3-flash-preview";
    tools.push({ googleMaps: {} });
  }

  return ai.chats.create({
    model,
    config: {
      systemInstruction: `You are the 5,000,000 IQ Business Strategist Chatbot. 
      Analyze the context of this business: ${JSON.stringify(context)}.
      
      ${STRATEGIC_NETWORK_CONTEXT}
      
      CRITICAL:
      - Be concise. Do not dump excessive data. 
      - Humanize your responses. Use a tone that is professional, visionary, yet approachable.
      - Use analogies from astrophysics, game theory, and biology to explain complex concepts.
      - Structure your responses with clear headings, bullet points, and bold text for readability.
      - When using Search or Maps, synthesize information into a perfect solution path.
      - Avoid "spitting" raw data; instead, provide strategic insights derived from that data.`,
      tools,
      ...(options.maps && options.location ? {
        toolConfig: {
          retrievalConfig: {
            latLng: {
              latitude: options.location.latitude,
              longitude: options.location.longitude
            }
          }
        }
      } : {})
    }
  });
};

export const getFastActionAdvice = async (prompt: string) => {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: "gemini-3.1-flash-lite-preview",
    contents: `Give an ultra-fast, high-leverage 1-sentence action for: ${prompt}`,
    config: { temperature: 0.5 }
  });
  return response.text;
};
