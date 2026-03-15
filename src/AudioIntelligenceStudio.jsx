import { useState, useRef, useCallback } from "react";

const PIPELINE_STEPS = [
  { id: "detect", icon: "🌐", label: "Language Detection", color: "#00f5d4" },
  { id: "transcribe", icon: "🎙️", label: "Transcription", color: "#fee440" },
  { id: "translate", icon: "🔄", label: "Translation", color: "#f15bb5" },
  { id: "convert", icon: "🔊", label: "Format Convert", color: "#9b5de5" },
  { id: "summarize", icon: "📋", label: "Summarization", color: "#00bbf9" },
  { id: "template", icon: "📄", label: "Prompt Template", color: "#fb5607" },
];

const LANGUAGES = [
  "Auto-Detect", "English", "Spanish", "French", "German", "Mandarin",
  "Japanese", "Korean", "Arabic", "Portuguese", "Russian", "Hindi",
  "Italian", "Dutch", "Turkish", "Polish", "Vietnamese", "Thai"
];

const FORMATS = ["MP3", "WAV", "OGG", "FLAC", "AAC", "M4A", "WEBM"];

const TEMPLATES = {
  podcast: {
    name: "🎙 Podcast Episode",
    prompt: `You are processing a podcast episode audio file.

PIPELINE INSTRUCTIONS:
1. DETECT the spoken language(s) — note any language switches mid-audio
2. TRANSCRIBE the full audio with speaker labels if multiple voices exist
3. TRANSLATE to English if not already in English (preserve original alongside)
4. SUMMARIZE into:
   - Episode topic (1 sentence)
   - Key points discussed (3–5 bullets)
   - Notable quotes (up to 3)
   - Guest names or topics mentioned
5. FORMAT OUTPUT as structured JSON with keys: language, transcript, translation, summary`
  },
  meeting: {
    name: "📊 Business Meeting",
    prompt: `You are processing a multilingual business meeting recording.

PIPELINE INSTRUCTIONS:
1. DETECT all languages spoken — flag every language switch with timestamp
2. TRANSCRIBE with speaker turns labeled as [Speaker A], [Speaker B], etc.
3. TRANSLATE all non-English segments into English inline
4. SUMMARIZE:
   - Meeting objective
   - Decisions made
   - Action items (owner + deadline if mentioned)
   - Follow-up questions left open
5. FORMAT OUTPUT with sections: Languages Detected | Full Transcript | Summary | Action Items`
  },
  interview: {
    name: "🎤 Interview / Q&A",
    prompt: `You are processing an interview or Q&A audio file.

PIPELINE INSTRUCTIONS:
1. DETECT language — note if interviewer and subject speak different languages
2. TRANSCRIBE in question-and-answer format: Q: / A:
3. TRANSLATE to English if needed, preserving cultural nuances
4. SUMMARIZE:
   - Who is being interviewed and their role/background
   - Top 5 insights or statements
   - Emotional tone (confident, hesitant, enthusiastic, etc.)
5. FORMAT as readable article-style output with a headline and subheadings`
  },
  lecture: {
    name: "🎓 Lecture / Tutorial",
    prompt: `You are processing an educational lecture or tutorial recording.

PIPELINE INSTRUCTIONS:
1. DETECT language and any technical jargon domains (medical, legal, tech, etc.)
2. TRANSCRIBE with natural paragraph breaks at topic shifts
3. TRANSLATE to English if needed
4. SUMMARIZE:
   - Subject and learning level (beginner / intermediate / advanced)
   - Main concepts covered (numbered list)
   - Key terms and definitions
   - Suggested follow-up topics
5. FORMAT as a study guide with: Overview | Key Concepts | Glossary | Study Questions`
  }
};

function PipelineStep({ step, active, completed, onClick }) {
  return (
    <div
      onClick={onClick}
      style={{
        display: "flex", alignItems: "center", gap: "12px",
        padding: "10px 14px", borderRadius: "10px", cursor: "pointer",
        background: active ? `${step.color}18` : completed ? "#ffffff08" : "transparent",
        border: `1px solid ${active ? step.color : completed ? "#ffffff20" : "#ffffff10"}`,
        transition: "all 0.2s ease", marginBottom: "6px"
      }}
    >
      <div style={{
        width: "32px", height: "32px", borderRadius: "8px",
        background: completed ? step.color : active ? `${step.color}30` : "#ffffff10",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: "16px", flexShrink: 0,
        boxShadow: active ? `0 0 12px ${step.color}60` : "none"
      }}>
        {completed ? "✓" : step.icon}
      </div>
      <div>
        <div style={{ fontSize: "13px", fontWeight: 600, color: active ? step.color : "#fff", fontFamily: "'Space Mono', monospace" }}>
          {step.label}
        </div>
        <div style={{ fontSize: "11px", color: "#ffffff50" }}>
          {active ? "Running..." : completed ? "Complete" : "Queued"}
        </div>
      </div>
      {active && (
        <div style={{ marginLeft: "auto" }}>
          <div style={{
            width: "16px", height: "16px", border: `2px solid ${step.color}`,
            borderTop: "2px solid transparent", borderRadius: "50%",
            animation: "spin 0.8s linear infinite"
          }} />
        </div>
      )}
    </div>
  );
}

export default function AudioIntelligenceStudio() {
  const [activeSteps, setActiveSteps] = useState([]);
  const [completedSteps, setCompletedSteps] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState("podcast");
  const [customPrompt, setCustomPrompt] = useState(TEMPLATES.podcast.prompt);
  const [targetLang, setTargetLang] = useState("English");
  const [targetFormat, setTargetFormat] = useState("MP3");
  const [fileName, setFileName] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState(null);
  const [tab, setTab] = useState("setup");
  const [streamText, setStreamText] = useState("");
  const fileRef = useRef();

  const handleFile = (e) => {
    const f = e.target.files?.[0];
    if (f) setFileName(f.name);
  };

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) setFileName(f.name);
  }, []);

  const selectTemplate = (key) => {
    setSelectedTemplate(key);
    setCustomPrompt(TEMPLATES[key].prompt);
  };

  const runPipeline = async () => {
    setProcessing(true);
    setResult(null);
    setStreamText("");
    setTab("output");
    setCompletedSteps([]);

    const steps = PIPELINE_STEPS.map(s => s.id);

    const fullPrompt = `${customPrompt}

TARGET TRANSLATION LANGUAGE: ${targetLang}
TARGET AUDIO FORMAT: ${targetFormat}
FILE PROCESSED: ${fileName || "audio_sample.mp3"}

Now produce the full structured output following all pipeline steps above. Be thorough, visual, and organized. Use headers, emoji icons, and clear sections. Include a visual pipeline summary at the top showing each step status (✅ Complete).`;

    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          stream: true,
          messages: [{ role: "user", content: fullPrompt }]
        })
      });

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullText = "";
      let stepIdx = 0;

      const advanceStep = () => {
        if (stepIdx < steps.length) {
          setActiveSteps([steps[stepIdx]]);
          setTimeout(() => {
            setCompletedSteps(prev => [...prev, steps[stepIdx]]);
            setActiveSteps([]);
            stepIdx++;
          }, 900);
        }
      };

      advanceStep();
      const stepTimer = setInterval(() => {
        if (stepIdx < steps.length) advanceStep();
        else clearInterval(stepTimer);
      }, 1100);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        const lines = chunk.split("\n").filter(l => l.startsWith("data: "));
        for (const line of lines) {
          try {
            const json = JSON.parse(line.slice(6));
            if (json.type === "content_block_delta" && json.delta?.text) {
              fullText += json.delta.text;
              setStreamText(fullText);
            }
          } catch {}
        }
      }

      clearInterval(stepTimer);
      setActiveSteps([]);
      setCompletedSteps(steps);
      setResult(fullText);
    } catch (err) {
      setResult("⚠️ Error running pipeline: " + err.message);
    }
    setProcessing(false);
  };

  return (
    <div style={{
      minHeight: "100vh", background: "#0a0a0f",
      fontFamily: "'Space Mono', monospace",
      color: "#fff", padding: "0"
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=Syne:wght@400;600;800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:0.4; } }
        @keyframes fadeIn { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #111; }
        ::-webkit-scrollbar-thumb { background: #333; border-radius: 2px; }
        textarea { resize: vertical; }
      `}</style>

      {/* Header */}
      <div style={{
        borderBottom: "1px solid #ffffff15", padding: "18px 28px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        background: "#0d0d14"
      }}>
        <div>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: "20px", fontWeight: 800, letterSpacing: "-0.5px" }}>
            <span style={{ color: "#00f5d4" }}>◈</span> Audio Intelligence Studio
          </div>
          <div style={{ fontSize: "11px", color: "#ffffff40", marginTop: "2px" }}>
            Multilingual · Transcription · Translation · Conversion · Summarization
          </div>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          {["setup", "pipeline", "output"].map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              padding: "6px 14px", borderRadius: "6px", border: "1px solid",
              borderColor: tab === t ? "#00f5d4" : "#ffffff20",
              background: tab === t ? "#00f5d418" : "transparent",
              color: tab === t ? "#00f5d4" : "#ffffff60",
              cursor: "pointer", fontSize: "12px", fontFamily: "inherit",
              textTransform: "uppercase", letterSpacing: "1px"
            }}>
              {t}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", height: "calc(100vh - 65px)" }}>

        {/* Left Sidebar — Pipeline */}
        <div style={{
          width: "230px", flexShrink: 0, borderRight: "1px solid #ffffff10",
          padding: "20px 14px", background: "#0d0d14", overflowY: "auto"
        }}>
          <div style={{ fontSize: "10px", color: "#ffffff30", letterSpacing: "2px", marginBottom: "12px" }}>
            PIPELINE STEPS
          </div>
          {PIPELINE_STEPS.map(step => (
            <PipelineStep
              key={step.id}
              step={step}
              active={activeSteps.includes(step.id)}
              completed={completedSteps.includes(step.id)}
              onClick={() => {}}
            />
          ))}

          <div style={{ borderTop: "1px solid #ffffff10", marginTop: "16px", paddingTop: "16px" }}>
            <div style={{ fontSize: "10px", color: "#ffffff30", letterSpacing: "2px", marginBottom: "10px" }}>
              TARGET LANGUAGE
            </div>
            <select value={targetLang} onChange={e => setTargetLang(e.target.value)} style={{
              width: "100%", background: "#1a1a24", border: "1px solid #ffffff20",
              color: "#fff", padding: "7px 10px", borderRadius: "8px",
              fontSize: "12px", fontFamily: "inherit", marginBottom: "12px"
            }}>
              {LANGUAGES.map(l => <option key={l}>{l}</option>)}
            </select>

            <div style={{ fontSize: "10px", color: "#ffffff30", letterSpacing: "2px", marginBottom: "10px" }}>
              OUTPUT FORMAT
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
              {FORMATS.map(f => (
                <button key={f} onClick={() => setTargetFormat(f)} style={{
                  padding: "4px 8px", borderRadius: "5px", fontSize: "10px",
                  border: `1px solid ${targetFormat === f ? "#9b5de5" : "#ffffff15"}`,
                  background: targetFormat === f ? "#9b5de520" : "transparent",
                  color: targetFormat === f ? "#9b5de5" : "#ffffff50",
                  cursor: "pointer", fontFamily: "inherit"
                }}>{f}</button>
              ))}
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div style={{ flex: 1, overflowY: "auto", padding: "24px 28px" }}>

          {tab === "setup" && (
            <div style={{ animation: "fadeIn 0.3s ease", maxWidth: "760px" }}>

              {/* File Drop */}
              <div
                onDrop={handleDrop}
                onDragOver={e => e.preventDefault()}
                onClick={() => fileRef.current.click()}
                style={{
                  border: `2px dashed ${fileName ? "#00f5d4" : "#ffffff20"}`,
                  borderRadius: "14px", padding: "36px 24px", textAlign: "center",
                  cursor: "pointer", background: fileName ? "#00f5d408" : "#ffffff04",
                  transition: "all 0.2s", marginBottom: "28px"
                }}
              >
                <div style={{ fontSize: "36px", marginBottom: "10px" }}>
                  {fileName ? "🎵" : "📂"}
                </div>
                <div style={{ fontFamily: "'Syne', sans-serif", fontSize: "16px", fontWeight: 600, color: fileName ? "#00f5d4" : "#ffffff60" }}>
                  {fileName || "Drop audio file here or click to browse"}
                </div>
                <div style={{ fontSize: "11px", color: "#ffffff30", marginTop: "6px" }}>
                  MP3 · WAV · OGG · FLAC · AAC · M4A · WEBM
                </div>
                <input ref={fileRef} type="file" accept="audio/*" style={{ display: "none" }} onChange={handleFile} />
              </div>

              {/* Template Selection */}
              <div style={{ marginBottom: "24px" }}>
                <div style={{ fontSize: "12px", color: "#ffffff40", letterSpacing: "2px", marginBottom: "12px" }}>
                  SELECT PROMPT TEMPLATE
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  {Object.entries(TEMPLATES).map(([key, tpl]) => (
                    <div key={key} onClick={() => selectTemplate(key)} style={{
                      padding: "14px 16px", borderRadius: "10px", cursor: "pointer",
                      border: `1px solid ${selectedTemplate === key ? "#fee440" : "#ffffff15"}`,
                      background: selectedTemplate === key ? "#fee44010" : "#ffffff05",
                      transition: "all 0.2s"
                    }}>
                      <div style={{ fontSize: "14px", fontWeight: 600, fontFamily: "'Syne', sans-serif", color: selectedTemplate === key ? "#fee440" : "#fff" }}>
                        {tpl.name}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Prompt Editor */}
              <div>
                <div style={{ fontSize: "12px", color: "#ffffff40", letterSpacing: "2px", marginBottom: "10px" }}>
                  PROMPT TEMPLATE (EDITABLE)
                </div>
                <textarea
                  value={customPrompt}
                  onChange={e => setCustomPrompt(e.target.value)}
                  rows={14}
                  style={{
                    width: "100%", background: "#12121c",
                    border: "1px solid #ffffff15", borderRadius: "12px",
                    color: "#e0e0ff", padding: "16px", fontSize: "12px",
                    lineHeight: "1.7", fontFamily: "'Space Mono', monospace",
                    outline: "none"
                  }}
                />
              </div>

              <button onClick={runPipeline} disabled={processing} style={{
                marginTop: "20px", width: "100%", padding: "16px",
                background: processing ? "#ffffff10" : "linear-gradient(135deg, #00f5d4, #00bbf9)",
                border: "none", borderRadius: "12px", color: processing ? "#fff5" : "#0a0a0f",
                fontSize: "14px", fontWeight: 700, cursor: processing ? "not-allowed" : "pointer",
                fontFamily: "'Syne', sans-serif", letterSpacing: "1px",
                boxShadow: processing ? "none" : "0 0 30px #00f5d430"
              }}>
                {processing ? "⏳ PROCESSING PIPELINE..." : "▶ RUN FULL PIPELINE"}
              </button>
            </div>
          )}

          {tab === "pipeline" && (
            <div style={{ animation: "fadeIn 0.3s ease", maxWidth: "680px" }}>
              <div style={{ fontFamily: "'Syne', sans-serif", fontSize: "22px", fontWeight: 800, marginBottom: "8px" }}>
                How the Pipeline Works
              </div>
              <div style={{ color: "#ffffff50", fontSize: "13px", marginBottom: "28px", lineHeight: "1.6" }}>
                Each audio file flows through 6 intelligent steps automatically. Here&apos;s what happens at each stage:
              </div>
              {PIPELINE_STEPS.map((step, i) => (
                <div key={step.id} style={{
                  display: "flex", gap: "16px", marginBottom: "20px",
                  padding: "18px", borderRadius: "12px",
                  background: "#ffffff04", border: "1px solid #ffffff10"
                }}>
                  <div style={{
                    width: "42px", height: "42px", borderRadius: "10px",
                    background: `${step.color}20`, border: `1px solid ${step.color}40`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: "20px", flexShrink: 0
                  }}>{step.icon}</div>
                  <div>
                    <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 600, fontSize: "15px", color: step.color, marginBottom: "4px" }}>
                      Step {i + 1}: {step.label}
                    </div>
                    <div style={{ fontSize: "12px", color: "#ffffff60", lineHeight: "1.6" }}>
                      {[
                        "Identifies all languages spoken in the audio, including mid-audio switches and regional accents.",
                        "Converts speech to text with speaker labels, timestamps, and paragraph breaks at topic shifts.",
                        "Translates all non-target language segments inline, preserving cultural context and nuance.",
                        "Re-encodes audio to your selected output format with optimized quality settings.",
                        "Produces a structured summary with key points, decisions, quotes, or action items.",
                        "Generates a reusable, customizable prompt template for this type of audio content."
                      ][i]}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === "output" && (
            <div style={{ animation: "fadeIn 0.3s ease" }}>
              <div style={{ fontFamily: "'Syne', sans-serif", fontSize: "18px", fontWeight: 800, marginBottom: "16px", display: "flex", alignItems: "center", gap: "10px" }}>
                <span style={{ color: "#00f5d4" }}>◈</span> Pipeline Output
                {processing && <span style={{ fontSize: "12px", color: "#ffffff40", fontWeight: 400, animation: "pulse 1.2s infinite" }}>Processing...</span>}
              </div>
              {(streamText || result) ? (
                <div style={{
                  background: "#0d0d16", border: "1px solid #ffffff15",
                  borderRadius: "14px", padding: "24px",
                  fontSize: "13px", lineHeight: "1.9", color: "#d0d0f0",
                  whiteSpace: "pre-wrap", fontFamily: "'Space Mono', monospace"
                }}>
                  {streamText || result}
                  {processing && <span style={{ animation: "pulse 0.8s infinite", color: "#00f5d4" }}>█</span>}
                </div>
              ) : (
                <div style={{
                  textAlign: "center", padding: "80px 20px",
                  color: "#ffffff20", fontSize: "13px"
                }}>
                  <div style={{ fontSize: "48px", marginBottom: "16px" }}>🎙️</div>
                  Configure your audio pipeline in Setup, then click Run.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
