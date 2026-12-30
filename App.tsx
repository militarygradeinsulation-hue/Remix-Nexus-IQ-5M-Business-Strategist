
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { runInitialAnalysis, createBusinessChat, getFastActionAdvice, getSolutionBreakdown, getScenarioExpansion, generateSpeech, generateInfographic, getAI } from './geminiService';
import { AnalysisResult, Message, GroundingChunk, Pattern, Gap, Solution, HistoryItem } from './types';
import { BrainIcon, UploadIcon, SendIcon, AlertTriangleIcon, CheckCircleIcon, ZapIcon, SearchIcon, PlayIcon, PauseIcon, SpeakerIcon } from './components/Icons';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, ResponsiveContainer, Treemap, Tooltip } from 'recharts';
import ReactMarkdown from 'react-markdown';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

const TreemapContent = (props: any) => {
  const { x, y, width, height, severity, name, isLightMode, selectedGap, setSelectedGap, analysis, depth } = props;
  
  // Only render leaf nodes (depth 1 in our case)
  if (depth === 0) return null;

  let fill;
  let textFill;
  
  const isSelected = selectedGap?.title === name;
  
  if (isLightMode) {
    fill = severity === 'Critical' ? '#000000' : severity === 'Moderate' ? '#d4d4d8' : '#f4f4f5';
    if (isSelected) fill = '#3b82f6'; // Blue highlight
    textFill = (severity === 'Critical' || isSelected) ? '#ffffff' : '#000000';
  } else {
    fill = severity === 'Critical' ? '#ffffff' : severity === 'Moderate' ? '#27272a' : '#18181b';
    if (isSelected) fill = '#3b82f6'; // Blue highlight
    textFill = (severity === 'Critical' && !isSelected) ? '#000000' : '#ffffff';
  }
  
  const padding = 4;
  const fontSize = Math.min(9, Math.max(7, width / 12));

  return (
    <g onClick={() => {
      const gap = analysis?.gaps.find((g: any) => g.title === name);
      if (gap) setSelectedGap(gap);
    }}>
      <rect 
        x={x} 
        y={y} 
        width={width} 
        height={height} 
        rx={8}
        style={{ 
          fill, 
          stroke: isSelected ? '#3b82f6' : (isLightMode ? '#eee' : '#000'), 
          strokeWidth: isSelected ? 2 : 1, 
          cursor: 'pointer',
          transition: 'all 0.3s ease'
        }} 
      />
      {width > 30 && height > 15 && (
        <foreignObject 
          x={x + padding} 
          y={y + padding} 
          width={width - padding * 2} 
          height={height - padding * 2}
        >
          <div className="flex items-center justify-center w-full h-full text-center leading-tight pointer-events-none select-none">
            <span style={{ 
              color: textFill, 
              fontSize: `${fontSize}px`, 
              fontWeight: 900, 
              textTransform: 'uppercase',
              wordBreak: 'break-word',
              display: '-webkit-box',
              WebkitLineClamp: height < 30 ? 1 : 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden'
            }}>
              {name}
            </span>
          </div>
        </foreignObject>
      )}
    </g>
  );
};

const App: React.FC = () => {
  const [inputText, setInputText] = useState('');
  const [inputImages, setInputImages] = useState<{ data: string, mimeType: string }[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [deepThink, setDeepThink] = useState(true);
  const [useSearch, setUseSearch] = useState(false);
  const [useMaps, setUseMaps] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [dynamicIQ, setDynamicIQ] = useState<number>(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatMode, setChatMode] = useState<'text' | 'image'>('text');
  const [chatSearchInput, setChatSearchInput] = useState('');
  const [chatSession, setChatSession] = useState<any>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [hasKey, setHasKey] = useState<boolean>(true); // Assume key is always active
  const [location, setLocation] = useState<{ latitude: number, longitude: number } | undefined>(undefined);
  const [fastAdvice, setFastAdvice] = useState<string | null>(null);
  const [isLightMode, setIsLightMode] = useState(false);
  const [fontSize, setFontSize] = useState(10);
  const [showAutoSaveToast, setShowAutoSaveToast] = useState(false);
  const [hasAutoSave, setHasAutoSave] = useState(false);
  
  // Pattern controls
  const [patternFilter, setPatternFilter] = useState<'All' | 'Good' | 'Bad'>('All');
  const [patternSort, setPatternSort] = useState<'Name' | 'Score'>('Score');
  const [selectedGap, setSelectedGap] = useState<Gap | null>(null);
  const [selectedPattern, setSelectedPattern] = useState<Pattern | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [showLibrary, setShowLibrary] = useState(false);
  const [lastAutoSave, setLastAutoSave] = useState<string | null>(null);
  const [expandedSteps, setExpandedSteps] = useState<Set<number>>(new Set());
  const [stepScenarios, setStepScenarios] = useState<Record<number, string>>({});
  const [isExpandingStep, setIsExpandingStep] = useState<number | null>(null);

  // Solution controls
  const [expandedSolutionIdx, setExpandedSolutionIdx] = useState<number | null>(null);

  // Audio controls
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [currentAudioUrl, setCurrentAudioUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Infographic controls
  const [infographicUrl, setInfographicUrl] = useState<string | null>(null);
  const [isGeneratingInfographic, setIsGeneratingInfographic] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const reportRef = useRef<HTMLDivElement>(null);
  const lastInfographicCompanyRef = useRef<string | null>(null);

  const startOver = () => {
    if (analysis && !confirm("Strategic reset? This will clear the current analysis and chat.")) return;
    setAnalysis(null);
    setInputText('');
    setInputImages([]);
    setMessages([]);
    setChatSession(null);
    setFastAdvice(null);
    setDynamicIQ(0);
    setInfographicUrl(null);
    lastInfographicCompanyRef.current = null;
    localStorage.removeItem('nexus_iq_analysis_data');
    localStorage.removeItem('nexus_iq_report_autosave');
  };

  // Load history on mount
  useEffect(() => {
    const savedHistory = localStorage.getItem('nexus_iq_history');
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (e) {
        console.error("Failed to load history", e);
      }
    }
  }, []);

  // Save history when it changes
  useEffect(() => {
    if (history.length > 0) {
      localStorage.setItem('nexus_iq_history', JSON.stringify(history));
    }
  }, [history]);

  const addToHistory = (newAnalysis: AnalysisResult) => {
    const item: HistoryItem = {
      id: Math.random().toString(36).substr(2, 9),
      companyName: newAnalysis.companyName || "Unknown Entity",
      date: new Date().toLocaleString(),
      analysis: newAnalysis
    };
    setHistory(prev => [item, ...prev].slice(0, 20)); // Keep last 20
  };

  const downloadPDF = async () => {
    if (!analysis) return;
    
    const doc = new jsPDF('p', 'mm', 'a4');
    const margin = 20;
    let y = 20;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(24);
    doc.text("NEXUS IQ STRATEGIC REPORT", margin, y);
    y += 15;

    doc.setFontSize(14);
    doc.text(`Entity: ${analysis.companyName}`, margin, y);
    y += 10;
    doc.text(`Date: ${new Date().toLocaleDateString()}`, margin, y);
    y += 10;
    doc.text(`Business IQ Rating: ${analysis.businessIQRating.toFixed(1)}/100`, margin, y);
    y += 15;

    doc.setFontSize(16);
    doc.text("EXECUTIVE SUMMARY", margin, y);
    y += 10;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const summaryLines = doc.splitTextToSize(analysis.executiveSummary, 170);
    doc.text(summaryLines, margin, y);
    y += (summaryLines.length * 5) + 10;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("CRITICAL GAPS", margin, y);
    y += 10;
    analysis.gaps.forEach(gap => {
      if (y > 270) { doc.addPage(); y = 20; }
      doc.setFontSize(12);
      doc.text(`[${gap.severity}] ${gap.title}`, margin, y);
      y += 6;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      const gapLines = doc.splitTextToSize(gap.description, 170);
      doc.text(gapLines, margin, y);
      y += (gapLines.length * 5) + 5;
      doc.setFont("helvetica", "bold");
    });
    y += 10;

    if (analysis.websiteIssues && analysis.websiteIssues.length > 0) {
      doc.setFontSize(16);
      doc.text("WEBSITE ANALYSIS", margin, y);
      y += 10;
      analysis.websiteIssues.forEach(issue => {
        if (y > 270) { doc.addPage(); y = 20; }
        doc.setFontSize(12);
        doc.text(issue.title, margin, y);
        y += 6;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        const issueLines = doc.splitTextToSize(`${issue.description} Impact: ${issue.impact}`, 170);
        doc.text(issueLines, margin, y);
        y += (issueLines.length * 5) + 5;
        doc.setFont("helvetica", "bold");
      });
      y += 10;
    }

    doc.setFontSize(16);
    doc.text("SOURCES & EVIDENCE (2025-2026)", margin, y);
    y += 10;
    analysis.sources?.forEach(source => {
      if (y > 270) { doc.addPage(); y = 20; }
      doc.setFontSize(11);
      doc.text(source.title, margin, y);
      y += 5;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      const factLines = doc.splitTextToSize(source.fact, 170);
      doc.text(factLines, margin, y);
      y += (factLines.length * 4) + 2;
      doc.setTextColor(0, 0, 255);
      doc.text(source.url, margin, y);
      doc.setTextColor(0, 0, 0);
      y += 8;
      doc.setFont("helvetica", "bold");
    });

    doc.save(`NexusIQ_${analysis.companyName.replace(/\s+/g, '_')}_Report.pdf`);
  };

  useEffect(() => {
    // No need to check key, it's assumed active.
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        setLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      }, () => console.warn("Location access denied"));
    }
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  useEffect(() => {
    if (analysis) {
      // Clamp rating to 1-100 to prevent layout breakage
      const rawIQ = analysis.businessIQRating;
      const clamped = rawIQ > 100 ? 99.9 : rawIQ < 0 ? 0 : rawIQ;
      setDynamicIQ(clamped);
    }
  }, [analysis]);

  // Removed checkKey and handleSelectKey functions

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const newImages: { data: string, mimeType: string }[] = [];
      const filesToProcess = Array.from(files).slice(0, 5 - inputImages.length); // Limit to 5 total
      
      if (files.length + inputImages.length > 5) {
        alert("Maximum of 5 images allowed. Only the first 5 will be added.");
      }

      let processedCount = 0;
      filesToProcess.forEach(file => {
        if (file.type.startsWith('image/')) {
          const reader = new FileReader();
          reader.onload = (event) => {
            const base64 = (event.target?.result as string).split(',')[1];
            newImages.push({ data: base64, mimeType: file.type });
            processedCount++;
            if (processedCount === filesToProcess.length) {
              setInputImages(prev => [...prev, ...newImages]);
            }
          };
          reader.readAsDataURL(file);
        } else {
          // Handle text file
          const reader = new FileReader();
          reader.onload = (event) => {
            const text = event.target?.result as string;
            setInputText(prev => prev + (prev ? '\n' : '') + text);
            processedCount++;
            if (processedCount === filesToProcess.length && newImages.length > 0) {
              setInputImages(prev => [...prev, ...newImages]);
            }
          };
          reader.readAsText(file);
        }
      });
    }
    // Reset file input
    e.target.value = '';
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeImage = (index: number) => {
    setInputImages(prev => prev.filter((_, i) => i !== index));
  };

  const startAnalysis = async () => {
    if (!inputText.trim() && inputImages.length === 0) return;
    
    setIsAnalyzing(true);
    setFastAdvice(null);
    setExpandedSteps(new Set());
    setStepScenarios({});
    setInfographicUrl(null);
    lastInfographicCompanyRef.current = null;
    try {
      const result = await runInitialAnalysis(inputText, inputImages, { deepThink, useSearch: true });
      setAnalysis(result);
      addToHistory(result);
      
      const session = createBusinessChat(result, { search: true, maps: useMaps, location });
      setChatSession(session);
      setMessages([{ role: 'model', content: `Neural handshake established for **${result.companyName}**. I have analyzed their strategic DNA, website integrity, and market positioning for 2025/2026. How shall we proceed with the optimization?` }]);
      
      const fast = await getFastActionAdvice(result.executiveSummary);
      setFastAdvice(fast || null);
    } catch (error: any) {
      console.error(error);
      const errStr = error.toString();
      if (errStr.includes("429") || errStr.includes("quota")) {
        alert("Strategic buffers full. Please authenticate with a paid key or disable 'Deep' mode to use standard neural processing.");
      } else {
        alert("Nexus Link interrupted. Retry calibration.");
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleStepClick = async (idx: number, step: string) => {
    if (expandedSteps.has(idx)) {
      setExpandedSteps(prev => {
        const newSet = new Set(prev);
        newSet.delete(idx);
        return newSet;
      });
      return;
    }

    if (stepScenarios[idx]) {
      setExpandedSteps(prev => new Set(prev).add(idx));
      return;
    }

    if (!analysis) return;

    setIsExpandingStep(idx);
    try {
      // Get all scenarios that were generated before this one
      const previousScenarios: string[] = Object.entries(stepScenarios)
        .filter(([key]) => parseInt(key) < idx)
        .sort(([a], [b]) => parseInt(a) - parseInt(b))
        .map(([, val]) => val as string);

      const scenario = await getScenarioExpansion(step, analysis, previousScenarios);
      setStepScenarios(prev => ({ ...prev, [idx]: scenario }));
      setExpandedSteps(prev => new Set(prev).add(idx));
    } catch (error) {
      console.error(error);
    } finally {
      setIsExpandingStep(null);
    }
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim() || !chatSession) return;
    const userMsg = chatInput;
    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setChatInput('');
    setIsTyping(true);

    setDynamicIQ(prev => Math.min(prev + 0.5, 99.9));

    try {
      if (chatMode === 'image' || userMsg.toLowerCase().startsWith('/image ')) {
        const prompt = userMsg.toLowerCase().startsWith('/image ') ? userMsg.substring(7) : userMsg;
        setMessages(prev => [...prev, { role: 'model', content: "Generating image..." }]);
        
        const ai = getAI();
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-image',
          contents: {
            parts: [{ text: prompt }],
          },
          config: {
            imageConfig: {
              aspectRatio: "16:9",
            }
          }
        });

        let imageUrl = null;
        for (const part of response.candidates?.[0]?.content?.parts || []) {
          if (part.inlineData) {
            const mimeType = part.inlineData.mimeType || 'image/png';
            imageUrl = `data:${mimeType};base64,${part.inlineData.data}`;
            break;
          }
        }

        if (imageUrl) {
          setMessages(prev => {
            const newMsgs = [...prev];
            newMsgs[newMsgs.length - 1].content = `Generated image for: "${prompt}"`;
            newMsgs[newMsgs.length - 1].imageUrl = imageUrl;
            return newMsgs;
          });
        } else {
          throw new Error("No image data returned");
        }
      } else {
        let fullResponse = "";
        const stream = await chatSession.sendMessageStream({ message: userMsg });
        setMessages(prev => [...prev, { role: 'model', content: "" }]);

        for await (const chunk of stream) {
          const text = chunk.text || "";
          fullResponse += text;
          const grounding = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;

          setMessages(prev => {
            const newMsgs = [...prev];
            const lastMsg = newMsgs[newMsgs.length - 1];
            lastMsg.content = fullResponse;
            if (grounding) {
              lastMsg.grounding = Array.from(new Set([...(lastMsg.grounding || []), ...grounding]));
            }
            return newMsgs;
          });
        }
      }
    } catch (error: any) {
      console.error(error);
      setMessages(prev => {
        const newMsgs = [...prev];
        const lastMsg = newMsgs[newMsgs.length - 1];
        if (lastMsg.role === 'model' && lastMsg.content === "Generating image...") {
          lastMsg.content = "Image generation failed. Please try again.";
        } else if (lastMsg.role === 'model' && lastMsg.content === "") {
          lastMsg.content = "Neural handshake failed. Your strategic complexity may require a higher tier API key.";
        } else {
          newMsgs.push({ role: 'model', content: "Neural handshake failed. Your strategic complexity may require a higher tier API key." });
        }
        return newMsgs;
      });
    } finally {
      setIsTyping(false);
    }
  };

  const handleTargetedSearch = async () => {
    if (!chatSearchInput.trim() || !chatSession || isTyping) return;
    const searchQuery = chatSearchInput.trim();
    setChatSearchInput('');
    setMessages(prev => [...prev, { role: 'user', content: `🔍 TARGETED SEARCH: ${searchQuery}` }]);
    setIsTyping(true);

    setDynamicIQ(prev => Math.min(prev + 0.8, 100));

    try {
      let fullResponse = "";
      // Explicitly instructing the model to perform a search
      const stream = await chatSession.sendMessageStream({ 
        message: `Perform a targeted Google Search for: "${searchQuery}". Provide a comprehensive summary of the findings, identify key insights relevant to our analysis, and list all sources used.` 
      });
      setMessages(prev => [...prev, { role: 'model', content: "" }]);

      for await (const chunk of stream) {
        const text = chunk.text || "";
        fullResponse += text;
        const grounding = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;

        setMessages(prev => {
          const newMsgs = [...prev];
          const lastMsg = newMsgs[newMsgs.length - 1];
          lastMsg.content = fullResponse;
          if (grounding) {
            lastMsg.grounding = Array.from(new Set([...(lastMsg.grounding || []), ...grounding]));
          }
          return newMsgs;
        });
      }
    } catch (error: any) {
      console.error(error);
      setMessages(prev => [...prev, { role: 'model', content: "Search neural link failed. Please retry." }]);
    } finally {
      setIsTyping(false);
    }
  };

  const handlePlayText = async (text: string) => {
    if (isSynthesizing) return;
    
    // If already playing this text, just toggle
    if (isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
      return;
    }

    setIsSynthesizing(true);
    try {
      const base64 = await generateSpeech(text);
      const blob = await fetch(`data:audio/mp3;base64,${base64}`).then(res => res.blob());
      const url = URL.createObjectURL(blob);
      
      if (currentAudioUrl) URL.revokeObjectURL(currentAudioUrl);
      setCurrentAudioUrl(url);
      
      if (audioRef.current) {
        audioRef.current.src = url;
        audioRef.current.playbackRate = playbackRate;
        audioRef.current.play();
        setIsPlaying(true);
      }
    } catch (error) {
      console.error("Speech synthesis failed", error);
    } finally {
      setIsSynthesizing(false);
    }
  };

  const togglePlayback = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play();
    }
    setIsPlaying(!isPlaying);
  };

  const handleRateChange = (rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

  const handleGenerateInfographic = async () => {
    if (!analysis || isGeneratingInfographic) return;
    setIsGeneratingInfographic(true);
    try {
      const url = await generateInfographic(analysis);
      setInfographicUrl(url);
    } catch (error) {
      console.error("Failed to generate infographic", error);
    } finally {
      setIsGeneratingInfographic(false);
    }
  };

  useEffect(() => {
    if (analysis && analysis.companyName !== lastInfographicCompanyRef.current && !isGeneratingInfographic && !infographicUrl) {
      lastInfographicCompanyRef.current = analysis.companyName;
      handleGenerateInfographic();
    }
  }, [analysis, isGeneratingInfographic, infographicUrl]);

  const handleSolutionClick = async (idx: number) => {
    if (!analysis) return;
    if (expandedSolutionIdx === idx) {
      setExpandedSolutionIdx(null);
      return;
    }

    setExpandedSolutionIdx(idx);
    
    const solution = analysis.solutions[idx];
    if (solution.breakdown) return;

    setAnalysis(prev => {
      if (!prev) return prev;
      const newSolutions = [...prev.solutions];
      newSolutions[idx] = { ...newSolutions[idx], isLoadingBreakdown: true };
      return { ...prev, solutions: newSolutions };
    });

    setDynamicIQ(prev => Math.min(prev + 1.2, 100));

    try {
      const breakdown = await getSolutionBreakdown(solution.title, analysis.executiveSummary);
      setAnalysis(prev => {
        if (!prev) return prev;
        const newSolutions = [...prev.solutions];
        newSolutions[idx] = { ...newSolutions[idx], breakdown, isLoadingBreakdown: false };
        return { ...prev, solutions: newSolutions };
      });
    } catch (e) {
      console.error(e);
      setAnalysis(prev => {
        if (!prev) return prev;
        const newSolutions = [...prev.solutions];
        newSolutions[idx] = { ...newSolutions[idx], isLoadingBreakdown: false };
        return { ...prev, solutions: newSolutions };
      });
    }
  };

  const filteredPatterns = useMemo(() => {
    if (!analysis) return [];
    let list = [...analysis.patterns];
    if (patternFilter !== 'All') {
      list = list.filter(p => p.status === patternFilter);
    }
    list.sort((a, b) => {
      if (patternSort === 'Name') return a.name.localeCompare(b.name);
      return b.score - a.score;
    });
    return list;
  }, [analysis, patternFilter, patternSort]);

  const treemapData = useMemo(() => {
    if (!analysis) return [];
    return [{
      name: 'Gaps',
      children: analysis.gaps.map(gap => ({
        name: gap.title,
        size: gap.severity === 'Critical' ? 40 : gap.severity === 'Moderate' ? 20 : 10,
        severity: gap.severity,
        category: gap.category
      }))
    }];
  }, [analysis]);

  // Restore from auto-save on mount
  useEffect(() => {
    const savedData = localStorage.getItem('nexus_iq_analysis_data');
    if (savedData) {
      setHasAutoSave(true);
    }
  }, []);

  const restoreSession = () => {
    const savedData = localStorage.getItem('nexus_iq_analysis_data');
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        setAnalysis(parsed);
        setHasAutoSave(false);
        // Re-initialize chat session if needed, or let the user do it
      } catch (e) {
        console.error("Failed to restore session", e);
      }
    }
  };

  const generateMarkdown = () => {
    if (!analysis) return "";
    return `
# Nexus IQ Strategic Report
**Executive Summary**
${analysis.executiveSummary}

**Business IQ Rating:** ${dynamicIQ.toFixed(2)}/100

## Identified Gaps
${analysis.gaps.map(g => `- **[${g.severity}] ${g.title}**: ${g.description}`).join('\n')}

## Pattern DNA
${analysis.patterns.map(p => `- **${p.name} (${p.status})**: ${p.reasoning}`).join('\n')}

## Engineered Solutions
${analysis.solutions.map(s => `- **${s.title}**: ${s.action} (Impact: ${s.impact})`).join('\n')}

## Next Steps
${analysis.nextSteps.map(step => `- ${step}`).join('\n')}

---
*Generated by Nexus IQ 5,000,000 IQ Strategy Engine*
    `.trim();
  };

  // Auto-save logic
  useEffect(() => {
    if (!analysis) return;
    
    const timer = setTimeout(() => {
      const content = generateMarkdown();
      localStorage.setItem('nexus_iq_report_autosave', content);
      localStorage.setItem('nexus_iq_analysis_data', JSON.stringify(analysis));
      setLastAutoSave(new Date().toLocaleTimeString());
      setShowAutoSaveToast(true);
      setTimeout(() => setShowAutoSaveToast(false), 3000);
    }, 10000); // Auto-save after 10 seconds of no changes

    return () => clearTimeout(timer);
  }, [analysis, dynamicIQ]);

  const exportMarkdown = () => {
    if (!analysis) return;
    const content = generateMarkdown();

    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `NexusIQ_Strategy_${new Date().toISOString().slice(0,10)}.md`;
    link.click();
  };

  // Dynamic Theme variables
  const themeBg = isLightMode ? 'bg-white' : 'bg-black';
  const themeText = isLightMode ? 'text-black' : 'text-white';
  const themeBorder = isLightMode ? 'border-black/10' : 'border-white/10';
  const themePanel = isLightMode ? 'bg-black/[0.03]' : 'bg-white/[0.03]';
  const themeButtonPrimary = isLightMode ? 'bg-black text-white hover:bg-zinc-800' : 'bg-white text-black hover:bg-zinc-200';
  const themeIconBg = isLightMode ? 'bg-black' : 'bg-white';
  const themeIconStroke = isLightMode ? 'text-white' : 'text-black';
  const themeMutedText = isLightMode ? 'text-zinc-600' : 'text-zinc-500';
  const themeHeadingMuted = isLightMode ? 'text-zinc-400' : 'text-zinc-600';

  return (
    <div 
      className={`min-h-screen flex flex-col max-w-full mx-auto px-4 py-4 md:px-8 md:py-6 space-y-8 transition-colors duration-500 selection:bg-${isLightMode ? 'black' : 'white'} selection:text-${isLightMode ? 'white' : 'black'} ${themeBg} ${themeText}`}
      style={{ fontSize: `${fontSize}px` } as React.CSSProperties}
    >
      <style>{`
        * { font-size: inherit !important; }
        h1, h2, h3, h4, h5, h6, p, span, div, button, input, textarea, select { font-size: ${fontSize}px !important; }
        .mono { font-family: 'JetBrains Mono', monospace !important; }
      `}</style>
      {/* Library Panel */}
      {showLibrary && (
        <div className={`fixed right-0 top-0 h-full w-80 z-50 shadow-2xl transform transition-transform duration-300 ${isLightMode ? 'bg-white border-l border-black/10' : 'bg-zinc-900 border-l border-white/10'} p-6 overflow-y-auto`}>
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-xl font-black uppercase tracking-tighter mono">Strategic Library</h2>
            <div className="flex items-center gap-4">
              {history.length > 0 && (
                <button 
                  onClick={() => {
                    if (confirm("Clear all strategic archives?")) {
                      setHistory([]);
                      localStorage.removeItem('nexus_iq_history');
                    }
                  }}
                  className="text-[9px] font-black uppercase tracking-widest opacity-30 hover:opacity-100 hover:text-red-500 transition-all"
                >
                  Clear All
                </button>
              )}
              <button onClick={() => setShowLibrary(false)} className="opacity-50 hover:opacity-100">✕</button>
            </div>
          </div>
          
          {history.length === 0 ? (
            <p className={`text-xs ${themeMutedText} italic`}>No strategic blueprints archived yet.</p>
          ) : (
            <div className="space-y-4">
              {history.map((item) => (
                <div 
                  key={item.id}
                  onClick={() => {
                    setAnalysis(item.analysis);
                    setShowLibrary(false);
                  }}
                  className={`p-4 rounded-xl border ${themeBorder} ${themePanel} cursor-pointer hover:border-blue-500 transition-all group`}
                >
                  <h3 className="font-black uppercase text-xs mb-1 group-hover:text-blue-500">{item.companyName}</h3>
                  <p className={`text-[10px] ${themeMutedText} mono`}>{item.date}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-500">
                      IQ {item.analysis.businessIQRating.toFixed(1)}
                    </span>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        setHistory(prev => prev.filter(h => h.id !== item.id));
                      }}
                      className="text-[9px] opacity-0 group-hover:opacity-50 hover:text-red-500"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Gap Detail Modal */}
      {selectedGap && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`w-full max-w-md p-8 rounded-3xl border ${themeBorder} ${themeBg} shadow-2xl animate-in zoom-in duration-300`}>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${selectedGap.severity === 'Critical' ? 'bg-red-500/20 text-red-500' : 'bg-zinc-500/20 text-zinc-500'}`}>
                  <AlertTriangleIcon />
                </div>
                <div>
                  <h2 className="text-xl font-black uppercase tracking-tighter mono">{selectedGap.title}</h2>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-black uppercase tracking-widest ${selectedGap.severity === 'Critical' ? 'text-red-500' : 'text-zinc-500'}`}>
                      {selectedGap.severity} Severity
                    </span>
                    <span className={`text-[10px] font-black uppercase tracking-widest opacity-40`}>•</span>
                    <span className={`text-[10px] font-black uppercase tracking-widest opacity-60`}>
                      {selectedGap.category}
                    </span>
                  </div>
                </div>
              </div>
              <button onClick={() => setSelectedGap(null)} className="opacity-50 hover:opacity-100">✕</button>
            </div>
            
            <div className={`p-6 rounded-2xl ${themePanel} border ${themeBorder} mb-6`}>
              <p className="text-sm leading-relaxed">{selectedGap.description}</p>
            </div>
            
            <div className="flex justify-end">
              <button 
                onClick={() => setSelectedGap(null)}
                className={`px-8 py-3 rounded-full font-black uppercase text-[11px] tracking-widest ${themeButtonPrimary}`}
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pattern Detail Modal */}
      {selectedPattern && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`w-full max-w-md p-8 rounded-3xl border ${themeBorder} ${themeBg} shadow-2xl animate-in zoom-in duration-300`}>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${selectedPattern.status === 'Good' ? 'bg-green-500/20 text-green-500' : 'bg-red-500/20 text-red-500'}`}>
                  {selectedPattern.status === 'Good' ? <CheckCircleIcon /> : <AlertTriangleIcon />}
                </div>
                <div>
                  <h2 className="text-xl font-black uppercase tracking-tighter mono">{selectedPattern.name}</h2>
                  <span className={`text-[10px] font-black uppercase tracking-widest ${selectedPattern.status === 'Good' ? 'text-green-500' : 'text-red-500'}`}>
                    {selectedPattern.status === 'Good' ? 'Optimized Vector' : 'Critical Fracture'}
                  </span>
                </div>
              </div>
              <button onClick={() => setSelectedPattern(null)} className="opacity-50 hover:opacity-100">✕</button>
            </div>
            
            <div className={`p-6 rounded-2xl ${themePanel} border ${themeBorder} mb-6`}>
              <p className="text-sm leading-relaxed">{selectedPattern.reasoning}</p>
            </div>
            
            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <span className={`text-[9px] font-black uppercase tracking-widest ${themeMutedText}`}>Strategic Score</span>
                <span className="text-2xl font-black mono">{selectedPattern.score}%</span>
              </div>
              <button 
                onClick={() => setSelectedPattern(null)}
                className={`px-8 py-3 rounded-full font-black uppercase text-[11px] tracking-widest ${themeButtonPrimary}`}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={`fixed inset-0 pointer-events-none opacity-20 z-[-1] transition-opacity duration-1000 ${isLightMode ? 'bg-[radial-gradient(circle_at_center,_#ddd_0%,_#fff_100%)]' : 'bg-[radial-gradient(circle_at_center,_#111_0%,_#000_100%)]'}`}></div>

      {/* Header */}
      <header className={`flex flex-col md:flex-row items-center justify-between border-b ${isLightMode ? 'border-black/5' : 'border-white/5'} pb-6 gap-6 relative`}>
        <div className="flex items-center space-x-4">
          <div className={`${themeIconBg} p-2 rounded-full shadow-[0_0_30px_rgba(${isLightMode ? '0,0,0' : '255,255,255'},0.1)] group transition-all duration-500 hover:scale-110`}>
            <div className={`${themeIconStroke} scale-110 transition-transform duration-1000 group-hover:rotate-[360deg]`}>
              <BrainIcon />
            </div>
          </div>
          <div>
            <h1 className={`text-3xl font-black tracking-tighter ${themeText} uppercase mono leading-none group cursor-default`}>
              NEXUS <span className={`${isLightMode ? 'group-hover:text-zinc-400' : 'group-hover:text-zinc-500'} transition-colors`}>IQ</span>
            </h1>
            <div className="flex items-center space-x-2 mt-1">
              <span className="flex h-1.5 w-1.5 relative">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${isLightMode ? 'bg-blue-400' : 'bg-green-400'} opacity-75`}></span>
                <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${isLightMode ? 'bg-blue-500' : 'bg-green-500'}`}></span>
              </span>
              <p className={`text-[9px] ${themeMutedText} font-black tracking-[0.3em] uppercase`}>Tactical Polymath Engine</p>
            </div>
          </div>
        </div>
        
          <div className="flex flex-wrap items-center justify-center gap-6">
            <div className="flex items-center gap-4 px-6 py-3 rounded-full border border-white/10 bg-white/5">
              <span className="text-[10px] font-black uppercase tracking-widest opacity-50">Scale</span>
              <input 
                type="range" 
                min="10" 
                max="24" 
                step="1"
                value={fontSize} 
                onChange={(e) => setFontSize(parseInt(e.target.value))}
                className="w-48 accent-current cursor-pointer"
              />
              <span className="text-[10px] font-black mono w-8 text-right">{fontSize}px</span>
            </div>

            <button 
              onClick={() => setIsLightMode(!isLightMode)}
            className={`px-6 py-3 border rounded-full text-[11px] font-black uppercase tracking-widest transition-all ${isLightMode ? 'border-black/20 text-black bg-black/5 hover:bg-black/10' : 'border-white/20 text-white bg-white/5 hover:bg-white/10'}`}
          >
            {isLightMode ? 'Switch Dark' : 'Invert Theme'}
          </button>

          {hasAutoSave && !analysis && (
            <button 
              onClick={restoreSession}
              className={`px-6 py-3 border rounded-full text-[11px] font-black uppercase tracking-widest transition-all bg-blue-500 text-white border-blue-400 hover:bg-blue-600 shadow-lg shadow-blue-500/20 flex items-center gap-2 animate-pulse`}
            >
              <ZapIcon /> Restore Last Session
            </button>
          )}

          {analysis && (
            <div className="flex gap-2">
              <button 
                onClick={handleGenerateInfographic}
                disabled={isGeneratingInfographic}
                className={`px-6 py-3 border rounded-full text-[11px] font-black uppercase tracking-widest transition-all ${isLightMode ? 'bg-black/5 border-black/10 text-black hover:bg-black/10' : 'bg-white/5 border-white/10 text-white hover:bg-white/10'} flex items-center gap-2 disabled:opacity-50`}
              >
                {isGeneratingInfographic ? (
                  <><div className={`animate-spin rounded-full h-3 w-3 border-b-2 ${isLightMode ? 'border-black' : 'border-white'}`}></div> Gen...</>
                ) : (
                  <><BrainIcon className="w-3 h-3" /> Infographic</>
                )}
              </button>
              <button 
                onClick={exportMarkdown}
                className={`px-6 py-3 border rounded-full text-[11px] font-black uppercase tracking-widest transition-all ${isLightMode ? 'bg-black/5 border-black/10 text-black hover:bg-black/10' : 'bg-white/5 border-white/10 text-white hover:bg-white/10'} flex items-center gap-2`}
              >
                <UploadIcon /> MD
              </button>
              <button 
                onClick={downloadPDF}
                className={`px-6 py-3 border rounded-full text-[11px] font-black uppercase tracking-widest transition-all bg-red-500 text-white border-red-400 hover:bg-red-600 shadow-lg shadow-red-500/20 flex items-center gap-2`}
              >
                PDF
              </button>
            </div>
          )}

          <button 
            onClick={() => setShowLibrary(!showLibrary)}
            className={`px-6 py-3 border rounded-full text-[11px] font-black uppercase tracking-widest transition-all ${isLightMode ? 'bg-black/5 border-black/10 text-black hover:bg-black/10' : 'bg-white/5 border-white/10 text-white hover:bg-white/10'} flex items-center gap-2 relative`}
          >
            Library {history.length > 0 && <span className="absolute -top-1 -right-1 w-4 h-4 bg-blue-500 rounded-full text-[8px] flex items-center justify-center text-white">{history.length}</span>}
          </button>

          <button 
            onClick={startOver}
            className={`px-6 py-3 border rounded-full text-[11px] font-black uppercase tracking-widest transition-all ${isLightMode ? 'bg-black text-white hover:bg-zinc-800' : 'bg-white text-black hover:bg-zinc-200'} flex items-center gap-2`}
          >
            Start Over
          </button>

          <div className={`flex p-1 rounded-2xl border backdrop-blur-xl ${isLightMode ? 'bg-black/5 border-black/5' : 'bg-white/5 border-white/5'}`}>
            {[
              { label: 'Deep', state: deepThink, toggle: () => setDeepThink(!deepThink) },
              { label: 'Search', state: useSearch, toggle: () => { setUseSearch(!useSearch); setUseMaps(false); } },
              { label: 'Maps', state: useMaps, toggle: () => { setUseMaps(!useMaps); setUseSearch(false); } }
            ].map((btn) => (
              <button 
                key={btn.label}
                onClick={btn.toggle}
                className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all duration-300 ${btn.state ? (isLightMode ? 'bg-black text-white' : 'bg-white text-black') + ' shadow-lg scale-105' : themeMutedText + ' hover:text-current'}`}
              >
                {btn.label}
              </button>
            ))}
          </div>
          {/* Removed API Key Authorization Button */}
        </div>
      </header>

      {!analysis ? (
        <div className="flex-1 flex flex-col items-center justify-center space-y-20 animate-subtle-fade">
          <div className="text-center space-y-6 max-w-4xl floating">
            <h2 className={`text-6xl md:text-[8rem] font-black ${themeText} tracking-tighter leading-[0.8] transition-all`}>
              Solve <br/> Anything.
            </h2>
            <p className={`text-lg md:text-2xl ${themeMutedText} font-light max-w-2xl mx-auto leading-tight px-4`}>
              Upload your architecture. The 5M IQ engine will find the fractures you missed.
            </p>
          </div>

          <div className="w-full max-w-3xl space-y-8 group">
            <div className={`relative glass-panel rounded-3xl p-1 glow-pulse transition-all duration-1000 border ${themeBorder} hover:border-current/30`}>
              {inputImages.length > 0 && (
                <div className="absolute top-4 left-4 z-10 flex gap-2 flex-wrap max-w-[calc(100%-4rem)]">
                  {inputImages.map((img, idx) => (
                    <div key={idx} className="relative w-16 h-16 rounded-xl overflow-hidden border border-white/20 shadow-2xl group/preview">
                      <img 
                        src={`data:${img.mimeType};base64,${img.data}`} 
                        className="w-full h-full object-cover"
                        alt={`Business Visual Preview ${idx + 1}`}
                        referrerPolicy="no-referrer"
                      />
                      <button 
                        onClick={() => removeImage(idx)}
                        className="absolute top-1 right-1 p-1 bg-black/60 rounded-full opacity-0 group-hover/preview:opacity-100 transition-opacity hover:bg-red-500/40"
                      >
                        <AlertTriangleIcon className="w-2.5 h-2.5 text-white rotate-45" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Initialize strategic data stream here... (Paste context or upload business visuals)"
                className={`w-full h-64 bg-transparent rounded-3xl p-8 ${inputImages.length > 0 ? 'pt-24' : ''} text-xl font-light focus:outline-none transition-all placeholder:${isLightMode ? 'text-zinc-300' : 'text-zinc-800'} resize-none leading-relaxed tracking-tight`}
              />
              <div className="absolute bottom-6 right-6 flex space-x-3 z-20">
                <label className={`flex items-center justify-center p-4 rounded-2xl cursor-pointer transition-all border ${themeBorder} ${isLightMode ? 'bg-black/5 hover:bg-black/10' : 'bg-white/5 hover:bg-white/10'} group active:scale-90`}>
                  <UploadIcon />
                  <input type="file" multiple className="hidden" onChange={handleFileUpload} accept=".txt,.md,image/*" />
                </label>
              </div>
            </div>

            <button
              onClick={startAnalysis}
              disabled={isAnalyzing || (!inputText.trim() && inputImages.length === 0)}
              className={`w-full ${themeButtonPrimary} disabled:opacity-20 disabled:cursor-not-allowed font-black py-6 rounded-2xl text-2xl shadow-[0_20px_50px_rgba(${isLightMode ? '0,0,0' : '255,255,255'},0.15)] transition-all flex items-center justify-center space-x-4 uppercase tracking-tighter active:scale-[0.97]`}
            >
              {isAnalyzing ? (
                <>
                  <div className={`animate-spin rounded-full h-8 w-8 border-b-2 ${isLightMode ? 'border-white' : 'border-black'}`}></div>
                  <span className="mono">Dismantling Complexity...</span>
                </>
              ) : (
                <>
                  <ZapIcon />
                  <span>Execute Analysis</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-6 animate-subtle-fade">
          {/* Left Column: Stats & Synthesis */}
          <div className="xl:col-span-3 space-y-6">
            <div className={`glass-panel rounded-3xl p-6 relative overflow-hidden group border ${themeBorder} hover:border-current/10 transition-all cursor-default`}>
              <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity scale-75">
                <BrainIcon />
              </div>
              <h3 className={`font-black ${themeHeadingMuted} text-[10px] uppercase tracking-[0.3em] mb-3 flex items-center justify-between`}>
                Strategic Synthesis
                <button 
                  onClick={() => handlePlayText(analysis.executiveSummary)}
                  className={`p-1.5 rounded-lg transition-all ${isLightMode ? 'hover:bg-black/5 text-black' : 'hover:bg-white/5 text-white'} ${isSynthesizing ? 'animate-pulse' : ''}`}
                  title="Read Aloud"
                >
                  <SpeakerIcon className="w-3 h-3" />
                </button>
              </h3>
              <p className={`${themeText} text-sm font-light leading-snug`}>"{analysis.executiveSummary}"</p>
              {fastAdvice && (
                <div className={`mt-4 p-3 rounded-xl animate-subtle-fade border ${themeBorder} ${isLightMode ? 'bg-black/[0.02]' : 'bg-white/[0.02]'}`}>
                  <p className={`font-black ${themeMutedText} text-[9px] uppercase tracking-widest mb-1 flex items-center gap-2`}>
                    <ZapIcon /> Rapid Directive
                  </p>
                  <p className={`text-xs font-medium ${isLightMode ? 'text-zinc-700' : 'text-zinc-300'}`}>{fastAdvice}</p>
                </div>
              )}
            </div>

            <div className={`glass-panel rounded-3xl p-6 flex flex-col items-center justify-center space-y-4 border ${themeBorder}`}>
              <h3 className={`font-black ${themeHeadingMuted} text-[10px] uppercase tracking-[0.3em]`}>Business IQ</h3>
              <div className={`font-black ${themeText} text-3xl tracking-tighter transition-all duration-500`}>{dynamicIQ.toFixed(1)}</div>
              <div className={`${isLightMode ? 'bg-black/5' : 'bg-white/5'} w-full h-1.5 rounded-full mt-2 overflow-hidden shadow-inner`}>
                <div 
                  className={`${isLightMode ? 'bg-black' : 'bg-white'} h-full transition-all duration-700 ease-out ${!isLightMode && 'shadow-[0_0_10px_white]'}`} 
                  style={{ width: `${dynamicIQ}%` }}
                />
              </div>
            </div>

            <div className={`glass-panel rounded-3xl p-6 flex flex-col justify-center space-y-3 border ${themeBorder}`}>
              <h3 className={`font-black ${themeHeadingMuted} text-[10px] uppercase tracking-[0.3em]`}>Neural Metrics</h3>
              <div className="space-y-2">
                {[
                  { label: 'Market Readiness', val: analysis.analytics.marketReadiness },
                  { label: 'Complexity', val: analysis.analytics.complexityScore },
                  { label: 'Risk Factor', val: analysis.analytics.riskFactor },
                  { label: 'Growth Potential', val: analysis.analytics.growthPotential },
                  { label: 'Sentiment', val: analysis.analytics.sentimentScore }
                ].map(stat => (
                  <div key={stat.label} className="flex flex-col gap-0.5">
                    <div className="flex justify-between items-center">
                      <span className={`text-[9px] font-black uppercase tracking-tighter opacity-50`}>{stat.label}</span>
                      <span className="text-[10px] font-black">{stat.val}%</span>
                    </div>
                    <div className="w-full h-1 bg-current/5 rounded-full overflow-hidden">
                      <div className="h-full bg-current opacity-30" style={{ width: `${stat.val}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {infographicUrl && (
              <div className={`glass-panel rounded-3xl p-6 border ${themeBorder} animate-subtle-fade`}>
                <h3 className={`font-black ${themeHeadingMuted} text-[10px] uppercase tracking-[0.3em] mb-4 flex items-center justify-between`}>
                  Generated Infographic
                  <button 
                    onClick={() => {
                      const link = document.createElement('a');
                      link.href = infographicUrl;
                      link.download = 'nexus-iq-infographic.png';
                      link.click();
                    }}
                    className={`p-1.5 rounded-lg transition-all ${isLightMode ? 'hover:bg-black/5 text-black' : 'hover:bg-white/5 text-white'}`}
                    title="Download Infographic"
                  >
                    <UploadIcon className="w-3 h-3" />
                  </button>
                </h3>
                <div className="rounded-xl overflow-hidden border border-white/10 bg-black/5">
                  <img src={infographicUrl} alt="Generated Infographic" className="w-full h-auto" />
                </div>
              </div>
            )}

            {/* Next Steps moved here for better vertical flow */}
            <div className={`glass-panel rounded-3xl p-6 border ${themeBorder}`}>
              <h3 className={`text-[10px] font-black ${themeText} mb-4 uppercase tracking-[0.2em]`}>Next Steps Directive</h3>
              <div className="space-y-3">
                {analysis.nextSteps.map((step, idx) => (
                  <div 
                    key={idx} 
                    onClick={() => handleStepClick(idx, step)}
                    className={`p-4 rounded-2xl text-xs border transition-all cursor-pointer group relative overflow-hidden ${
                      expandedSteps.has(idx) 
                        ? (isLightMode ? 'bg-black text-white border-black' : 'bg-white text-black border-white') 
                        : (isLightMode ? 'bg-black/[0.02] border-black/5 hover:border-black/20' : 'bg-white/5 border-white/5 hover:border-white/20')
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <p className={`font-black uppercase tracking-tight leading-tight ${expandedSteps.has(idx) ? '' : themeText}`}>{step}</p>
                      <div className={`shrink-0 transition-transform duration-500 scale-75 ${expandedSteps.has(idx) ? 'rotate-180' : ''}`}>
                        <ZapIcon />
                      </div>
                    </div>
                    
                    {isExpandingStep === idx && (
                      <div className="mt-2 flex items-center gap-2 animate-pulse">
                        <div className="w-0.5 h-0.5 rounded-full bg-current"></div>
                        <div className="w-0.5 h-0.5 rounded-full bg-current"></div>
                        <span className="text-[8px] font-black uppercase tracking-widest opacity-50">Simulating...</span>
                      </div>
                    )}

                    {expandedSteps.has(idx) && stepScenarios[idx] && (
                      <div className={`mt-4 p-4 rounded-xl border ${isLightMode ? 'bg-white/50 border-black/5' : 'bg-black/20 border-white/5'} animate-subtle-fade shadow-inner`}>
                        <div className="flex items-center gap-2 mb-2 opacity-50">
                          <ZapIcon className="w-3 h-3" />
                          <span className="text-[9px] font-black uppercase tracking-widest">Expanded Scenario</span>
                        </div>
                        <p className="text-[11px] font-light leading-relaxed opacity-90 whitespace-pre-wrap italic">
                          {stepScenarios[idx]}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Middle Column: Core Findings */}
          <div className="xl:col-span-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Pattern Visualization */}
              <div className={`glass-panel rounded-3xl p-6 border ${themeBorder}`}>
                <div className="flex justify-between items-start mb-6">
                  <h3 className={`text-xs font-black ${themeText} flex items-center gap-3 uppercase tracking-[0.2em]`}>
                    <div className={`${isLightMode ? 'bg-black/10' : 'bg-white/10'} p-1.5 rounded-lg scale-90`}><CheckCircleIcon /></div>
                    Engineered DNA
                  </h3>
                  <div className="flex items-center gap-1">
                    <select 
                      value={patternFilter} 
                      onChange={(e) => setPatternFilter(e.target.value as any)}
                      className={`${isLightMode ? 'bg-white/80 border-black/10 text-zinc-600' : 'bg-black/40 border-white/5 text-zinc-400'} text-[7px] border rounded px-1 py-0.5 outline-none uppercase font-black`}
                    >
                      <option value="All">All</option>
                      <option value="Good">Good</option>
                      <option value="Bad">Bad</option>
                    </select>
                    <button 
                      onClick={() => setPatternSort(patternSort === 'Name' ? 'Score' : 'Name')}
                      className={`${isLightMode ? 'bg-white/80 border-black/10 text-zinc-600' : 'bg-black/40 border-white/5 text-zinc-400'} text-[7px] border rounded px-1 py-0.5 uppercase font-black whitespace-nowrap`}
                    >
                      {patternSort}
                    </button>
                  </div>
                </div>
                <div className="h-64 mb-6">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart cx="50%" cy="50%" outerRadius="80%" data={filteredPatterns}>
                      <PolarGrid stroke={isLightMode ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.05)"} />
                      <PolarAngleAxis dataKey="name" stroke={isLightMode ? "#666" : "#aaa"} fontSize={8} fontWeight="900" />
                      <Radar name="Strategy" dataKey="score" stroke={isLightMode ? "#000" : "#fff"} fill={isLightMode ? "#000" : "#fff"} fillOpacity={0.1} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
                <div className={`mb-6 p-4 rounded-xl border ${themeBorder} ${isLightMode ? 'bg-black/[0.02]' : 'bg-white/[0.02]'}`}>
                  <p className={`text-[9px] font-black ${themeMutedText} uppercase tracking-widest mb-1`}>Neural DNA Summary</p>
                  <p className={`text-[11px] font-medium leading-tight ${isLightMode ? 'text-zinc-700' : 'text-zinc-300'}`}>
                    {analysis.patterns.filter(p => p.status === 'Good').length} positive markers detected. 
                    Core strategic DNA is {analysis.patterns.some(p => p.status === 'Bad') ? 'fractured' : 'stable'}.
                  </p>
                </div>
                <div className="space-y-3">
                  {filteredPatterns.slice(0, 6).map((p, idx) => (
                    <div 
                      key={idx} 
                      onClick={() => setSelectedPattern(p)}
                      className={`flex flex-col border-b ${isLightMode ? 'border-black/5' : 'border-white/5'} pb-2 group cursor-pointer hover:translate-x-1 transition-all duration-300`}
                    >
                      <div className="flex justify-between items-center mb-1">
                        <span className={`text-[10px] font-black uppercase tracking-widest ${p.status === 'Good' ? themeText : themeMutedText} group-hover:text-blue-500`}>{p.name}</span>
                        <div className={`w-1.5 h-1.5 rounded-full ${p.status === 'Good' ? (isLightMode ? 'bg-black' : 'bg-white shadow-[0_0_8px_white]') : (isLightMode ? 'bg-zinc-200' : 'bg-zinc-800')} group-hover:bg-blue-500`}></div>
                      </div>
                      <p className={`text-[10px] ${themeMutedText} leading-tight font-light ${isLightMode ? 'group-hover:text-black' : 'group-hover:text-zinc-300'} transition-colors`}>{p.reasoning}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Identified Gaps Treemap */}
              <div className={`glass-panel rounded-3xl p-6 border ${themeBorder}`}>
                <h3 className={`text-xs font-black ${themeText} mb-6 flex items-center gap-3 uppercase tracking-[0.2em]`}>
                  <div className={`${isLightMode ? 'bg-black/10' : 'bg-white/10'} p-1.5 rounded-lg scale-90`}><AlertTriangleIcon /></div>
                  Structural Gaps
                </h3>
                <div className={`h-64 mb-6 ${isLightMode ? 'bg-zinc-50' : 'bg-black/40'} rounded-2xl overflow-hidden p-1 border ${themeBorder}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <Treemap
                      data={treemapData}
                      dataKey="size"
                      isAnimationActive={false}
                      stroke={isLightMode ? "#ddd" : "#000"}
                      fill="#fff"
                      content={<TreemapContent isLightMode={isLightMode} selectedGap={selectedGap} setSelectedGap={setSelectedGap} analysis={analysis} />}
                    />
                  </ResponsiveContainer>
                </div>
                <div className={`mb-6 p-4 rounded-xl border ${themeBorder} ${isLightMode ? 'bg-black/[0.02]' : 'bg-white/[0.02]'}`}>
                  <p className={`text-[9px] font-black ${themeMutedText} uppercase tracking-widest mb-1`}>Structural Integrity</p>
                  <p className={`text-[11px] font-medium leading-tight ${isLightMode ? 'text-zinc-700' : 'text-zinc-300'}`}>
                    {analysis.gaps.filter(g => g.severity === 'Critical').length} critical fractures identified. 
                    Systemic risk is {analysis.gaps.length > 3 ? 'elevated' : 'manageable'}.
                  </p>
                </div>
                <div className="space-y-3">
                  {analysis.gaps.slice(0, 3).map((gap, idx) => (
                    <div 
                      key={idx} 
                      onClick={() => setSelectedGap(gap)}
                      className={`group transition-all hover:translate-x-1 duration-300 cursor-pointer p-2 rounded-xl border ${
                        selectedGap?.title === gap.title 
                          ? (isLightMode ? 'bg-blue-50 border-blue-200' : 'bg-blue-900/20 border-blue-500/50') 
                          : 'border-transparent'
                      }`}
                    >
                      <div className="flex justify-between items-center mb-1">
                        <h4 className={`font-black ${themeText} text-[10px] tracking-tight uppercase`}>{gap.title}</h4>
                        <span className={`text-[7px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-tighter ${
                          gap.severity === 'Critical' 
                            ? (isLightMode ? 'bg-black text-white' : 'bg-white text-black shadow-[0_0_15px_white]') 
                            : (isLightMode ? 'bg-zinc-100 text-zinc-500' : 'bg-zinc-900 text-zinc-400')
                        }`}>
                          {gap.severity}
                        </span>
                      </div>
                      <p className={`text-[10px] ${themeMutedText} leading-tight font-light ${isLightMode ? 'group-hover:text-black' : 'group-hover:text-zinc-400'} transition-colors line-clamp-1`}>{gap.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Website Integrity Analysis */}
              {analysis.websiteIssues && analysis.websiteIssues.length > 0 && (
                <div className={`glass-panel rounded-3xl p-6 border ${themeBorder}`}>
                  <h3 className={`text-xs font-black ${themeText} mb-6 flex items-center gap-3 uppercase tracking-[0.2em]`}>
                    <div className={`${isLightMode ? 'bg-black/10' : 'bg-white/10'} p-1.5 rounded-lg scale-90`}><UploadIcon /></div>
                    Website Integrity
                  </h3>
                  <div className="space-y-4">
                    {analysis.websiteIssues.map((issue, idx) => (
                      <div key={idx} className={`p-4 rounded-2xl ${themePanel} border ${themeBorder} group hover:border-blue-500/30 transition-all`}>
                        <h4 className="text-xs font-black uppercase mb-1 flex items-center justify-between">
                          {issue.title}
                          <span className="text-[8px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-500">Critical</span>
                        </h4>
                        <p className={`text-[10px] ${themeMutedText} leading-relaxed mb-2`}>{issue.description}</p>
                        <div className="flex items-center gap-2">
                          <span className="text-[8px] font-black uppercase tracking-widest opacity-40">Impact:</span>
                          <span className="text-[9px] font-medium text-blue-500">{issue.impact}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Evidence & Sources (2025-2026) */}
              {analysis.sources && analysis.sources.length > 0 && (
                <div className={`glass-panel rounded-3xl p-6 border ${themeBorder}`}>
                  <h3 className={`text-xs font-black ${themeText} mb-6 flex items-center gap-3 uppercase tracking-[0.2em]`}>
                    <div className={`${isLightMode ? 'bg-black/10' : 'bg-white/10'} p-1.5 rounded-lg scale-90`}><CheckCircleIcon /></div>
                    Strategic Evidence (2025-2026)
                  </h3>
                  <div className="space-y-4">
                    {analysis.sources.map((source, idx) => (
                      <div key={idx} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between">
                          <span className={`text-[10px] font-black uppercase tracking-widest ${themeText}`}>{source.title}</span>
                          <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-[8px] text-blue-500 hover:underline mono">Source ↗</a>
                        </div>
                        <p className={`text-[10px] ${themeMutedText} font-light leading-tight italic`}>"{source.fact}"</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Solution Architecture Interactive */}
            <div className={`glass-panel rounded-3xl p-6 border ${themeBorder}`}>
              <h3 className={`text-xs font-black ${themeText} mb-6 flex items-center gap-3 uppercase tracking-[0.2em]`}>
                <div className={`${isLightMode ? 'bg-black/10' : 'bg-white/10'} p-1.5 rounded-lg scale-90`}><ZapIcon /></div>
                Engineered Solutions
              </h3>
              <div className="grid grid-cols-1 gap-4">
                {analysis.solutions.map((sol, idx) => (
                  <div 
                    key={idx} 
                    onClick={() => handleSolutionClick(idx)}
                    className={`group glass-panel p-6 rounded-2xl transition-all border cursor-pointer ${expandedSolutionIdx === idx ? (isLightMode ? 'border-black/30 bg-black/[0.03]' : 'border-white/40 bg-white/10 shadow-[0_0_30px_rgba(255,255,255,0.05)]') : (isLightMode ? 'border-black/5 hover:border-black/20' : 'border-white/5 hover:border-white/20')}`}
                  >
                    <div className="flex justify-between items-start">
                      <div className="max-w-xl">
                        <div className="flex items-center gap-3 mb-2">
                          <h4 className={`font-black ${themeText} text-sm group-hover:translate-x-1 transition-transform uppercase tracking-tight`}>{sol.title}</h4>
                          <button 
                            onClick={(e) => { e.stopPropagation(); handlePlayText(`${sol.title}. ${sol.action}`); }}
                            className={`p-1 rounded-md opacity-0 group-hover:opacity-100 transition-all ${isLightMode ? 'hover:bg-black/5 text-black' : 'hover:bg-white/5 text-white'}`}
                          >
                            <SpeakerIcon className="w-3 h-3" />
                          </button>
                        </div>
                        <p className={`text-xs ${themeMutedText} font-light mb-4 leading-snug ${isLightMode ? 'group-hover:text-zinc-900' : 'group-hover:text-zinc-400'} transition-colors`}>{sol.action}</p>
                      </div>
                      <div className={`text-[8px] font-black ${themeHeadingMuted} uppercase tracking-[0.2em] text-right`}>
                        <span>Calibration</span>
                        <div className={`${themeText} text-sm`}>{sol.impact}</div>
                      </div>
                    </div>

                    {expandedSolutionIdx === idx && (
                      <div className={`mt-4 pt-4 border-t ${isLightMode ? 'border-black/5' : 'border-white/10'} animate-subtle-fade`}>
                        <h5 className={`text-[8px] font-black ${themeMutedText} uppercase tracking-[0.3em] mb-3`}>Tactical Implementation:</h5>
                        {sol.isLoadingBreakdown ? (
                          <div className="flex space-x-1.5 py-2">
                            <div className={`w-1 h-1 ${isLightMode ? 'bg-black' : 'bg-white'} rounded-full animate-bounce`}></div>
                            <div className={`w-1 h-1 ${isLightMode ? 'bg-black' : 'bg-white'} rounded-full animate-bounce delay-100`}></div>
                            <div className={`w-1 h-1 ${isLightMode ? 'bg-black' : 'bg-white'} rounded-full animate-bounce delay-200`}></div>
                          </div>
                        ) : sol.breakdown ? (
                          <div className="space-y-2">
                            {sol.breakdown.map((step, sIdx) => (
                              <div key={sIdx} className="flex items-start gap-3">
                                <span className={`text-[8px] font-black ${isLightMode ? 'bg-black text-white' : 'bg-white/10 text-white'} w-4 h-4 flex items-center justify-center rounded-full flex-shrink-0`}>{sIdx + 1}</span>
                                <p className={`text-xs ${isLightMode ? 'text-black' : 'text-white'} font-medium`}>{step}</p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className={`text-[10px] ${themeMutedText} italic`}>Click to generate tactical blueprint</p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Chat Sidebar */}
          <div className={`xl:col-span-3 flex flex-col glass-panel rounded-3xl h-[calc(100vh-180px)] overflow-hidden sticky top-6 border ${themeBorder} ${!isLightMode && 'shadow-[0_40px_100px_rgba(0,0,0,0.5)]'}`}>
            <div className={`p-6 border-b flex justify-between items-center backdrop-blur-3xl ${isLightMode ? 'bg-black/5 border-black/5' : 'bg-white/5 border-white/5'}`}>
              <div>
                <h3 className={`font-black text-[10px] tracking-[0.4em] uppercase ${themeMutedText}`}>Live IQ Directives</h3>
                <p className={`text-[8px] ${isLightMode ? 'text-zinc-400' : 'text-zinc-700'} font-bold uppercase mt-1`}>Status: Operational</p>
              </div>
              <div className="flex -space-x-1">
                {[1, 2, 3].map(i => (
                  <div key={i} className={`w-1.5 h-1.5 rounded-full border border-black ${isTyping ? (isLightMode ? 'bg-black animate-pulse' : 'bg-white animate-pulse') : (isLightMode ? 'bg-zinc-100' : 'bg-zinc-800')}`}></div>
                ))}
              </div>
            </div>

            {/* Targeted Search Bar */}
            <div className={`px-6 py-4 border-b ${isLightMode ? 'bg-zinc-50/50 border-black/5' : 'bg-white/5 border-white/5'}`}>
              <div className="relative">
                <input
                  type="text"
                  value={chatSearchInput}
                  onChange={(e) => setChatSearchInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleTargetedSearch()}
                  placeholder="Targeted Intelligence Search..."
                  className={`w-full rounded-lg py-2.5 pl-10 pr-4 text-[10px] font-medium outline-none transition-all ${isLightMode ? 'bg-white border border-black/10 focus:border-black/30 placeholder:text-zinc-400' : 'bg-black/40 border border-white/10 focus:border-white/30 placeholder:text-zinc-600'}`}
                />
                <div className={`absolute left-3 top-1/2 -translate-y-1/2 ${isLightMode ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  <SearchIcon className="w-3.5 h-3.5" />
                </div>
                {chatSearchInput.trim() && (
                  <button 
                    onClick={handleTargetedSearch}
                    className={`absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 rounded bg-blue-500 text-white text-[8px] font-black uppercase tracking-widest hover:bg-blue-600 transition-colors`}
                  >
                    Search
                  </button>
                )}
              </div>
            </div>
            
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-8 scroll-smooth transition-colors duration-500">
              {messages.map((msg, idx) => (
                <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-subtle-fade`}>
                  <div className={`max-w-[95%] p-5 rounded-2xl text-xs leading-relaxed transition-all markdown-body relative group/msg ${
                    msg.role === 'user' 
                      ? (isLightMode ? 'bg-black text-white font-bold rounded-tr-none shadow-xl scale-105' : 'bg-white text-black font-bold rounded-tr-none shadow-2xl scale-105')
                      : (isLightMode ? 'bg-zinc-100 text-zinc-900 font-light rounded-tl-none border border-black/5' : 'bg-white/5 text-zinc-300 font-light rounded-tl-none border border-white/5 hover:bg-white/10')
                  }`}>
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                    
                    {msg.imageUrl && (
                      <div className="mt-4 rounded-xl overflow-hidden border border-white/10 shadow-xl">
                        <img src={msg.imageUrl} alt="Generated Visual" className="w-full h-auto" />
                      </div>
                    )}
                    
                    <button 
                      onClick={() => handlePlayText(msg.content)}
                      className={`absolute -right-8 top-0 p-2 opacity-0 group-hover/msg:opacity-100 transition-all ${isLightMode ? 'text-black' : 'text-white'}`}
                      title="Read Aloud"
                    >
                      <SpeakerIcon className="w-3.5 h-3.5" />
                    </button>
                    
                    {msg.grounding && msg.grounding.length > 0 && (
                      <div className={`mt-6 pt-6 border-t ${isLightMode ? 'border-black/5' : 'border-white/5'} space-y-3`}>
                        <p className={`text-[8px] font-black ${isLightMode ? 'text-zinc-400' : 'text-zinc-600'} uppercase tracking-[0.3em]`}>Neural Verification Link:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.grounding.map((chunk, cIdx) => (
                            <div key={cIdx} className="w-full">
                              {chunk.web && (
                                <a href={chunk.web.uri} target="_blank" className={`${isLightMode ? 'text-zinc-700 hover:text-black' : 'text-zinc-500 hover:text-white'} underline decoration-current/10 transition-all flex items-center gap-2 py-0.5`}>
                                  <span className={`text-[7px] px-1.5 py-0.5 rounded uppercase font-black ${isLightMode ? 'bg-black/5' : 'bg-white/10'}`}>WEB</span>
                                  <span className="truncate">{chunk.web.title}</span>
                                </a>
                              )}
                              {chunk.maps && (
                                <a href={chunk.maps.uri} target="_blank" className={`${isLightMode ? 'text-zinc-700 hover:text-black' : 'text-zinc-500 hover:text-white'} underline decoration-current/10 transition-all flex items-center gap-2 py-0.5`}>
                                  <span className={`text-[7px] px-1.5 py-0.5 rounded uppercase font-black ${isLightMode ? 'bg-black/5' : 'bg-white/10'}`}>GEO</span>
                                  <span className="truncate">{chunk.maps.title}</span>
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {isTyping && (
                 <div className="flex justify-start animate-subtle-fade">
                    <div className={`${isLightMode ? 'bg-zinc-100' : 'bg-white/5'} p-5 rounded-2xl rounded-tl-none border ${themeBorder}`}>
                       <div className="flex space-x-1.5 py-1">
                          <div className={`w-1 h-1 ${isLightMode ? 'bg-black' : 'bg-white'} rounded-full animate-bounce`} style={{ animationDelay: '0ms' }}></div>
                          <div className={`w-1 h-1 ${isLightMode ? 'bg-black' : 'bg-white'} rounded-full animate-bounce`} style={{ animationDelay: '200ms' }}></div>
                          <div className={`w-1 h-1 ${isLightMode ? 'bg-black' : 'bg-white'} rounded-full animate-bounce`} style={{ animationDelay: '400ms' }}></div>
                       </div>
                    </div>
                 </div>
              )}
            </div>

            <div className={`p-6 border-t backdrop-blur-2xl ${isLightMode ? 'bg-zinc-50 border-black/5' : 'bg-black/90 border-white/5'}`}>
              <div className="flex items-center gap-2 mb-3">
                <button
                  onClick={() => setChatMode('text')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${chatMode === 'text' ? (isLightMode ? 'bg-black text-white' : 'bg-white text-black') : (isLightMode ? 'bg-black/5 text-zinc-500 hover:bg-black/10' : 'bg-white/5 text-zinc-400 hover:bg-white/10')}`}
                >
                  Text Chat
                </button>
                <button
                  onClick={() => setChatMode('image')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${chatMode === 'image' ? (isLightMode ? 'bg-black text-white' : 'bg-white text-black') : (isLightMode ? 'bg-black/5 text-zinc-500 hover:bg-black/10' : 'bg-white/5 text-zinc-400 hover:bg-white/10')}`}
                >
                  Image Gen
                </button>
              </div>
              <div className="relative group">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                  placeholder={chatMode === 'image' ? "Describe the image you want to generate..." : (useSearch ? "Verifying..." : useMaps ? "Locating..." : "Query...")}
                  className={`w-full rounded-xl py-4 pl-6 pr-14 text-xs font-light outline-none transition-all ${isLightMode ? 'bg-white border border-black/10 focus:border-black/30 placeholder:text-zinc-300' : 'bg-white/5 border border-white/10 focus:bg-white/10 focus:border-white/30 placeholder:text-zinc-800'}`}
                />
                <button 
                  onClick={handleSendMessage}
                  disabled={!chatInput.trim() || isTyping}
                  className={`absolute right-4 top-1/2 -translate-y-1/2 p-2 hover:scale-110 active:scale-90 transition-all disabled:opacity-20 ${isLightMode ? 'text-black' : 'text-white'}`}
                >
                  <SendIcon />
                </button>
              </div>
              <div className="flex justify-center items-center space-x-4 mt-4">
                <p className={`text-[7px] ${isLightMode ? 'text-zinc-400' : 'text-zinc-700'} font-black uppercase tracking-[0.3em]`}>
                  {chatMode === 'image' ? 'IMAGE_GEN_ACTIVE' : (useSearch ? 'WEB_ACTIVE' : useMaps ? 'GEO_ACTIVE' : 'CORE_PRO')}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Auto-save Toast */}
      {showAutoSaveToast && (
        <div className={`fixed bottom-12 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-full border shadow-2xl animate-subtle-fade flex items-center gap-3 ${isLightMode ? 'bg-white border-black/10 text-black' : 'bg-zinc-900 border-white/10 text-white'}`}>
          <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
          <span className="text-[10px] font-black uppercase tracking-widest">Nexus Report Auto-saved {lastAutoSave}</span>
        </div>
      )}

      {/* Gap Detail Overlay */}
      {selectedGap && (
        <div 
          className="fixed inset-0 z-[110] flex items-center justify-center p-6 bg-black/60 backdrop-blur-sm animate-subtle-fade"
          onClick={() => setSelectedGap(null)}
        >
          <div 
            className={`max-w-2xl w-full glass-panel rounded-[3rem] p-12 border shadow-2xl relative overflow-hidden ${isLightMode ? 'bg-white border-black/10' : 'bg-zinc-900 border-white/10'}`}
            onClick={e => e.stopPropagation()}
          >
            <div className={`absolute top-0 left-0 w-full h-2 ${selectedGap.severity === 'Critical' ? 'bg-red-500' : 'bg-amber-500'}`}></div>
            <button 
              onClick={() => setSelectedGap(null)}
              className={`absolute top-8 right-8 p-2 rounded-full transition-colors ${isLightMode ? 'hover:bg-black/5' : 'hover:bg-white/5'}`}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>

            <div className="space-y-8">
              <div>
                <span className={`text-[10px] font-black uppercase tracking-[0.5em] opacity-50 mb-4 block`}>{selectedGap.category}</span>
                <h2 className={`text-4xl font-black ${themeText} tracking-tighter leading-tight`}>{selectedGap.title}</h2>
              </div>

              <div className="flex items-center gap-4">
                <span className={`px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest ${
                  selectedGap.severity === 'Critical' 
                    ? (isLightMode ? 'bg-black text-white' : 'bg-white text-black') 
                    : (isLightMode ? 'bg-zinc-100 text-zinc-500' : 'bg-zinc-800 text-zinc-400')
                }`}>
                  Severity: {selectedGap.severity}
                </span>
                <button 
                  onClick={() => handlePlayText(`${selectedGap.title}. ${selectedGap.description}`)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${isLightMode ? 'bg-black/5 hover:bg-black/10 text-black' : 'bg-white/5 hover:bg-white/10 text-white'}`}
                >
                  <SpeakerIcon className="w-3 h-3" />
                  <span>Read Aloud</span>
                </button>
              </div>

              <div className="space-y-4">
                <h3 className={`text-xs font-black uppercase tracking-widest opacity-50`}>Strategic Impact</h3>
                <p className={`text-lg ${themeText} font-light leading-relaxed`}>
                  {selectedGap.description}
                </p>
              </div>

              <div className={`p-8 rounded-3xl border ${isLightMode ? 'bg-black/[0.02] border-black/5' : 'bg-white/5 border-white/5'}`}>
                <p className={`text-sm ${themeMutedText} italic`}>
                  "This structural fracture represents a critical failure point in the current neural architecture. Immediate remediation via Engineered Solutions is advised."
                </p>
              </div>

              <button 
                onClick={() => setSelectedGap(null)}
                className={`w-full py-6 rounded-2xl font-black uppercase tracking-widest transition-all ${isLightMode ? 'bg-black text-white hover:bg-zinc-800' : 'bg-white text-black hover:bg-zinc-200'}`}
              >
                Acknowledge Fracture
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Audio Controller */}
      {(isPlaying || isSynthesizing || currentAudioUrl) && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[120] px-6 py-3 rounded-full border shadow-2xl animate-subtle-fade flex items-center gap-6 ${isLightMode ? 'bg-white border-black/10 text-black' : 'bg-zinc-900 border-white/10 text-white'}`}>
          <div className="flex items-center gap-3">
            <div className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-green-500 animate-pulse' : 'bg-zinc-500'}`}></div>
            <span className="text-[9px] font-black uppercase tracking-[0.2em] mono">Neural Voice Stream</span>
          </div>
          
          <div className="h-4 w-[1px] bg-current/10"></div>
          
          <div className="flex items-center gap-4">
            <button 
              onClick={togglePlayback}
              disabled={isSynthesizing}
              className="hover:scale-110 active:scale-90 transition-all disabled:opacity-20"
            >
              {isPlaying ? <PauseIcon className="w-4 h-4" /> : <PlayIcon className="w-4 h-4" />}
            </button>
            
            <div className="flex items-center gap-2">
              <span className="text-[8px] font-black opacity-40">SPEED</span>
              <div className="flex bg-current/5 rounded-lg p-0.5">
                {[1, 1.25, 1.5, 2].map(rate => (
                  <button
                    key={rate}
                    onClick={() => handleRateChange(rate)}
                    className={`px-2 py-0.5 rounded text-[8px] font-black transition-all ${playbackRate === rate ? (isLightMode ? 'bg-black text-white' : 'bg-white text-black') : 'hover:bg-current/10'}`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            </div>
            
            <div className="h-4 w-[1px] bg-current/10 ml-2"></div>
            
            <button 
              onClick={() => {
                if (audioRef.current) {
                  audioRef.current.pause();
                }
                setIsPlaying(false);
                setCurrentAudioUrl(null);
              }}
              className="hover:scale-110 active:scale-90 transition-all opacity-50 hover:opacity-100"
              title="Close Player"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>

          {isSynthesizing && (
            <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1/2 h-0.5 bg-blue-500 animate-pulse rounded-full"></div>
          )}
        </div>
      )}

      <audio 
        ref={audioRef} 
        onEnded={() => setIsPlaying(false)} 
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        className="hidden" 
      />
    </div>
  );
};

export default App;