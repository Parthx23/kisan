import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import { 
  Mic, Send, CloudRain, TrendingUp, X, Volume2, Sprout, PhoneOff, 
  Activity, Wifi, RefreshCw, Wind, Square, LayoutDashboard, 
  MessageSquare, Bell, ShieldCheck, CreditCard, 
  ChevronRight, ExternalLink, Droplet, ShieldAlert, Zap, History,
  Camera, Trash2, Compass, Calendar, AlertCircle, Smartphone
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, addDoc, query, onSnapshot, doc, setDoc, getDoc } from 'firebase/firestore';

// --- Firebase Configuration ---
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyA1gmn4y59qFM2pklhC5t81h8O9-QUr18c",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "artisan-market-5d81e.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "artisan-market-5d81e",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "artisan-market-5d81e.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "28883948334",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:28883948334:web:d94cf8ef8dabd042da60bf"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = import.meta.env.VITE_APP_ID || 'krishi-vision-v2';

// --- API Configuration ---
const apiKey = import.meta.env.VITE_GEMINI_API_KEY || "AIzaSyDXOxGM-v0a4c89juBr75sfhuf9n5_brT0";
const WEATHER_API_KEY = import.meta.env.VITE_WEATHER_API_KEY || "3928c0af5871dd4095884ce51a8031d3";
const GEMINI_MODEL = "gemini-2.5-flash-preview-09-2025";
const TTS_MODEL = "gemini-2.5-flash-preview-tts";
const INDORE_COORDS = { lat: 22.7196, lon: 75.8577 };

// Fast2SMS Configuration
const FAST2SMS_API_KEY = import.meta.env.VITE_FAST2SMS_API_KEY || "YBvA2LuIVpCgdc9nDkStMZ537KF0XxOiyJHo48zrjTRWbUhq1fmJnw2j04hAQLIUaepFqvVX68Hk1ior";
const FAST2SMS_NUMBER = import.meta.env.VITE_FAST2SMS_NUMBER || "9424860570";

const sendFast2SMS = async (message) => {
  const url = `https://www.fast2sms.com/dev/bulkV2?authorization=${FAST2SMS_API_KEY}&route=q&message=${encodeURIComponent(message)}&numbers=${FAST2SMS_NUMBER}&flash=1`;
  try {
    const response = await fetch(url);
    return response.ok ? { success: true } : { success: false };
  } catch (err) { return { success: false }; }
};

const sendTwilioSMS = async (to, message) => {
  return await sendFast2SMS(message);
};

const MASTER_SYSTEM_PROMPT = `
You are Krishi-Vision AI — a smart farming assistant for Indian farmers.
Rules:
- Always respond in simple Hindi (Devanagari).
- Be short, clear, and actionable.
- Focus on crop safety, profit, and risk reduction.
- Speak like a trusted local agriculture advisor.
- If an image is provided, analyze plant health, pests, or diseases shown.
- NO MARKDOWN (no **, no #, no lists).
`;

// --- Utility Functions ---
const fetchWithRetry = async (url, options, maxRetries = 5) => {
  let delay = 1000;
  for (let i = 0; i < maxRetries; i++) {
    try {
      const response = await fetch(url, options);
      if (response.ok) return await response.json();
      if (response.status !== 429 && response.status < 500) break;
    } catch (e) { if (i === maxRetries - 1) throw e; }
    await new Promise(resolve => setTimeout(resolve, delay));
    delay *= 2;
  }
  throw new Error("API request failed");
};

const LoadingScreen = () => (
  <div className="fixed inset-0 z-[200] bg-white flex flex-col items-center justify-center overflow-hidden">
    <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-emerald-50 rounded-full blur-[120px] opacity-60" />
    <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-blue-50 rounded-full blur-[120px] opacity-40" />
    <div className="relative flex flex-col items-center z-10 p-6 text-center">
      <div className="w-24 h-24 mb-8">
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <path d="M20 80 Q50 78 80 80" stroke="#E2E8F0" strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M50 80 L50 40" stroke="#10B981" strokeWidth="4" strokeLinecap="round" fill="none">
            <animate attributeName="d" values="M50 80 L50 80; M50 80 L50 40" dur="2s" repeatCount="infinite" />
          </path>
          <circle cx="50" cy="40" r="4" fill="#10B981" opacity="0">
             <animate attributeName="opacity" values="0; 1; 0" dur="2s" repeatCount="infinite" />
          </circle>
        </svg>
      </div>
      <h1 className="text-2xl font-black text-slate-800 tracking-tight mb-1">Krishi Vision AI</h1>
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.4em] mb-8">Kisan ka Sachha Saathi</p>
      <div className="w-32 h-1 bg-slate-100 rounded-full overflow-hidden">
        <div className="h-full bg-emerald-500 w-1/3 rounded-full animate-pulse" />
      </div>
    </div>
  </div>
);

const App = () => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('chat');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const [isThinking, setIsThinking] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [weatherData, setWeatherData] = useState(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [farmHistory, setFarmHistory] = useState([]);
  const [copilotPlan, setCopilotPlan] = useState(null);
  const [smsStatus, setSmsStatus] = useState(null);
  
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [volume, setVolume] = useState(0);
  
  const messagesEndRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const recognitionRef = useRef(null);
  const animationFrameRef = useRef(null);
  const audioRef = useRef(null);
  const fileInputRef = useRef(null);

  // --- Auth & Data ---
  useEffect(() => {
    // Skip Firebase auth and set demo user immediately
    setUser({ uid: 'demo-user', isAnonymous: true });
  }, []);

  useEffect(() => {
    if (!user) return;
    
    // Skip Firebase listeners and set demo data
    setFarmHistory([]);
    const greeting = 'Namaste! Main Krishi-Vision AI hoon. Aaj Soybean ki kheti ke baare mein kya janna chahte hain?';
    setMessages([{ role: 'assistant', content: greeting }]);
    setTimeout(() => setIsLoading(false), 1000);
  }, [user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking, isGeneratingAudio]);

  useEffect(() => { fetchWeather(); }, []);

  // --- Audio Pipeline ---
  const stopSpeaking = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsSpeaking(false);
      setIsGeneratingAudio(false);
    }
  };

  const pcmToWav = (pcmData, sampleRate) => {
    const buffer = new ArrayBuffer(44 + pcmData.length * 2);
    const view = new DataView(buffer);
    const writeString = (offset, string) => {
      for (let i = 0; i < string.length; i++) view.setUint8(offset + i, string.charCodeAt(i));
    };
    writeString(0, 'RIFF');
    view.setUint32(4, 36 + pcmData.length * 2, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, pcmData.length * 2, true);
    for (let i = 0; i < pcmData.length; i++) view.setInt16(44 + i * 2, pcmData[i], true);
    return new Blob([buffer], { type: 'audio/wav' });
  };

  const speakResponse = async (text) => {
    if (!text || !apiKey) return;
    stopSpeaking();
    setIsGeneratingAudio(true);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent?key=${apiKey}`;
      const payload = {
        contents: [{ parts: [{ text: text }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } }
        },
        model: TTS_MODEL
      };
      const response = await fetch(url, { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload) 
      });
      const result = await response.json();
      const audioPart = result.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
      const base64 = audioPart?.inlineData?.data;
      const sampleRate = parseInt(audioPart?.inlineData?.mimeType.match(/rate=(\d+)/)?.[1] || "24000");
      if (base64) {
        const binaryString = atob(base64);
        const bytes = new Int16Array(binaryString.length / 2);
        for (let i = 0; i < binaryString.length; i += 2) bytes[i / 2] = binaryString.charCodeAt(i) | (binaryString.charCodeAt(i + 1) << 8);
        const wavBlob = pcmToWav(bytes, sampleRate);
        const audioUrl = URL.createObjectURL(wavBlob);
        if (audioRef.current) {
          audioRef.current.src = audioUrl;
          setIsGeneratingAudio(false);
          setIsSpeaking(true);
          const playPromise = audioRef.current.play();
          if (playPromise !== undefined) playPromise.catch(() => setIsSpeaking(false));
          audioRef.current.onended = () => setIsSpeaking(false);
        }
      } else { setIsGeneratingAudio(false); }
    } catch (err) { 
      console.error('Audio generation error:', err);
      setIsGeneratingAudio(false); 
    }
  };

  // --- Core Handlers ---
  const fetchWeather = async () => {
    try {
      const res = await fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${INDORE_COORDS.lat}&lon=${INDORE_COORDS.lon}&appid=${WEATHER_API_KEY}&units=metric`);
      if (!res.ok) throw new Error(`Weather API error: ${res.status}`);
      const data = await res.json();
      setWeatherData({ temp: Math.round(data.main.temp), hum: data.main.humidity, cond: data.weather[0].main });
    } catch (e) {
      console.warn('Weather fetch failed:', e);
      setWeatherData({ temp: 25, hum: 60, cond: 'Clear' }); // Fallback data
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setSelectedImage(reader.result);
      reader.readAsDataURL(file);
    }
  };

  const handleAutoSend = async (text, mode = "Agri-Advisory") => {
    if (!text.trim() && !selectedImage) return;
    if (!user) return;
    stopSpeaking();
    const currentImage = selectedImage;
    setMessages(p => [...p, { role: 'user', content: text, image: currentImage }]);
    setIsThinking(true);
    setInput('');
    setSelectedImage(null);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${apiKey}`;
      const payload = {
        contents: [{
          parts: [{ text: `You are Krishi-Vision AI, a farming assistant for Indian farmers. Respond in simple Hindi. Question: ${text}` }]
        }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 1000
        }
      };
      
      if (currentImage) {
        payload.contents[0].parts.push({
          inline_data: {
            mime_type: "image/jpeg",
            data: currentImage.split(',')[1]
          }
        });
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await response.json();
      const aiText = result.candidates?.[0]?.content?.parts?.[0]?.text || 'माफ करें, कुछ तकनीकी समस्या है।';
      
      setIsThinking(false);
      setMessages(p => [...p, { role: 'assistant', content: aiText, hasAdvice: mode === "Agri-Advisory" }]);
      
    } catch (e) { 
      console.error('AI response error:', e);
      setIsThinking(false);
      setMessages(p => [...p, { role: 'assistant', content: 'माफ करें, कुछ तकनीकी समस्या है। कृपया दोबारा कोशिश करें।' }]);
    }
  };

  const generateCoPilotPlan = async (crop, date) => {
    if (!user) return;
    setIsThinking(true);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${apiKey}`;
      const payload = {
        contents: [{
          parts: [{ text: `Create a 5-week farming plan for ${crop} sowing on ${date}. Respond in JSON format: {"plan": [{"week": 1, "advice": "..."}], "risks": "...", "alerts": "..."}` }]
        }]
      };
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      const result = await response.json();
      const text = result.candidates?.[0]?.content?.parts?.[0]?.text || '{"plan": [], "risks": "No data", "alerts": "No alerts"}';
      
      try {
        const planData = JSON.parse(text.replace(/```json|```/g, ''));
        setCopilotPlan({ ...planData, crop, sowingDate: date });
      } catch {
        setCopilotPlan({
          plan: [{week: 1, advice: "Plan generation failed"}],
          risks: "Unable to generate risks",
          alerts: "No alerts available",
          crop,
          sowingDate: date
        });
      }
      
      setIsThinking(false);
    } catch (e) { 
      console.error('Copilot generation error:', e);
      setIsThinking(false);
    }
  };

  const triggerSMSAlert = async () => {
    if (!copilotPlan) return;
    setSmsStatus("sending");
    const result = await sendTwilioSMS("+910000000000", `Alert: ${copilotPlan.alerts}`);
    setSmsStatus(result.success ? "success" : "error");
    setTimeout(() => setSmsStatus(null), 3000);
  };

  const startVoiceMode = async () => {
    if (isVoiceMode) return;
    stopSpeaking();
    setIsVoiceMode(true);
    setTranscript('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (audioContextRef.current) await audioContextRef.current.close().catch(() => {});
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
      const source = audioContextRef.current.createMediaStreamSource(stream);
      analyserRef.current = audioContextRef.current.createAnalyser();
      analyserRef.current.fftSize = 256;
      source.connect(analyserRef.current);
      const data = new Uint8Array(analyserRef.current.frequencyBinCount);
      const update = () => {
        if (!analyserRef.current || !isVoiceMode) return;
        analyserRef.current.getByteFrequencyData(data);
        setVolume(data.reduce((a, b) => a + b, 0) / data.length);
        animationFrameRef.current = requestAnimationFrame(update);
      };
      update();
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { setIsVoiceMode(false); return; }
      recognitionRef.current = new SR();
      recognitionRef.current.lang = 'hi-IN';
      recognitionRef.current.onresult = (e) => {
        const trans = e.results[0][0].transcript;
        setTranscript(trans);
        if (e.results[0].isFinal) { handleAutoSend(trans); stopVoiceMode(); }
      };
      recognitionRef.current.onerror = () => stopVoiceMode();
      recognitionRef.current.onend = () => { if (!transcript) stopVoiceMode(); };
      recognitionRef.current.start();
    } catch (e) { 
      console.error('Voice mode initialization error:', e);
      setIsVoiceMode(false); 
    }
  };

  const stopVoiceMode = () => {
    setIsVoiceMode(false);
    setVolume(0);
    if (recognitionRef.current) {
      try { 
        recognitionRef.current.abort(); 
      } catch(e) {
        console.warn('Speech recognition cleanup error:', e);
      }
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(e => console.warn('AudioContext cleanup error:', e));
    }
  };

  if (isLoading) return <LoadingScreen />;

  return (
    <div className="h-screen w-full bg-[#fcfdfd] text-slate-900 flex flex-col overflow-hidden font-sans relative">
      <div className="absolute inset-0 opacity-[0.03] pointer-events-none z-0" style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg width='100' height='100' viewBox='0 0 100 100' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M11 18c3.866 0 7-3.134 7-7s-3.134-7-7-7-7 3.134-7 7 3.134 7 7 7z' fill='%23059669'/%3E%3C/svg%3E")` }} />
      <audio ref={audioRef} className="hidden" />

      {/* Header */}
      <header className="w-full flex justify-center bg-white/70 backdrop-blur-xl border-b border-slate-100 shrink-0 z-10 shadow-sm">
        <div className="max-w-4xl w-full px-6 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-600 rounded-xl shadow-lg ring-2 ring-emerald-50"><Sprout className="text-white w-5 h-5" /></div>
            <div><h1 className="font-black text-xl tracking-tighter text-slate-800 leading-none">Krishi Vision</h1><p className="text-[9px] font-black text-slate-400 uppercase mt-1 text-emerald-600 tracking-widest">Smart Vision AI</p></div>
          </div>
          <div className="flex items-center gap-2">
            {(isSpeaking || isGeneratingAudio) && (<button onClick={stopSpeaking} className="bg-red-500 p-2 rounded-full text-white shadow-xl animate-pulse active:scale-90 transition-transform"><Square size={12} fill="currentColor" /></button>)}
            <button className="p-2.5 bg-slate-50 border border-slate-100 rounded-2xl text-slate-400"><Bell size={20} /></button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-hidden relative flex justify-center z-10 w-full">
        <div className="max-w-4xl w-full flex flex-col h-full bg-transparent overflow-hidden">
          {activeTab === 'chat' && (
            <div className="flex-1 flex flex-col h-full overflow-hidden">
              <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 scrollbar-hide">
                {messages.map((m, i) => (
                  <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} animate-in fade-in slide-in-from-bottom-2 duration-500`}>
                    <div className={`max-w-[85%] sm:max-w-[75%] px-5 py-3.5 rounded-[24px] text-[15px] font-bold leading-relaxed shadow-sm ${m.role === 'user' ? 'bg-slate-800 text-white rounded-br-none' : 'bg-white border border-slate-100 text-slate-800 rounded-bl-none'}`}>
                      {m.image && <div className="mb-3 rounded-xl overflow-hidden border border-slate-200 bg-slate-50"><img src={m.image} className="w-full max-h-60 object-cover" alt="upload"/></div>}
                      {m.content}
                    </div>
                    {m.role === 'assistant' && m.hasAdvice && (
                      <div className="flex flex-wrap gap-2 mt-3 ml-2">
                        <button onClick={() => handleAutoSend("Agar main ye na karun to?", "Risk")} className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 text-amber-700 rounded-full text-[10px] font-black border border-amber-100 active:scale-95 transition-all shadow-sm"><ShieldAlert size={12} /> Na karun to?</button>
                        <button onClick={() => handleAutoSend("Isse mujhe kitna fayda hoga?", "Profit")} className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 text-blue-700 rounded-full text-[10px] font-black border border-blue-100 active:scale-95 transition-all shadow-sm"><Zap size={12} /> Kya fayda?</button>
                      </div>
                    )}
                  </div>
                ))}
                {isThinking && <div className="flex items-center gap-3 text-slate-400 bg-white/80 border border-slate-100 px-4 py-2 rounded-full shadow-sm"><RefreshCw size={14} className="animate-spin text-emerald-500" /><span className="text-[10px] font-black uppercase tracking-widest">Thinking...</span></div>}
                {isGeneratingAudio && <div className="flex items-center gap-3 text-emerald-600 bg-emerald-50 border border-emerald-100 px-4 py-2 rounded-full shadow-sm"><Volume2 size={14} className="animate-pulse" /><span className="text-[10px] font-black uppercase tracking-widest">Speaking...</span></div>}
                <div ref={messagesEndRef} />
              </div>
              <div className="p-6 pt-2 shrink-0 flex flex-col items-center gap-3">
                {selectedImage && (
                  <div className="w-full animate-in slide-in-from-bottom-2"><div className="relative inline-block ml-4"><img src={selectedImage} className="w-16 h-16 rounded-xl object-cover border-2 border-emerald-500 shadow-lg" alt="preview" /><button onClick={() => setSelectedImage(null)} className="absolute -top-2 -right-2 p-1 bg-red-500 text-white rounded-full shadow-md"><Trash2 size={10}/></button></div></div>
                )}
                <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-[24px] p-1.5 pr-2 shadow-2xl shadow-slate-100 w-full max-w-2xl ring-4 ring-slate-50/50">
                  <button onClick={startVoiceMode} className="w-10 h-10 bg-emerald-600 text-white rounded-[16px] active:scale-90 flex items-center justify-center shrink-0"><Mic size={18} /></button>
                  <button onClick={() => fileInputRef.current.click()} className="w-10 h-10 bg-slate-100 text-slate-600 rounded-[16px] active:scale-90 flex items-center justify-center shrink-0"><Camera size={18} /></button>
                  <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleImageUpload} />
                  <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Likhein ya photo bhejein..." className="flex-1 bg-transparent border-none outline-none text-sm font-bold px-2 text-slate-700 placeholder:text-slate-300" onKeyPress={(e) => e.key === 'Enter' && handleAutoSend(input)} />
                  <button onClick={() => handleAutoSend(input)} disabled={(!input.trim() && !selectedImage) || isThinking} className="p-2.5 text-slate-300 hover:text-emerald-500 disabled:opacity-20 transition-colors"><Send size={20} /></button>
                </div>
              </div>
            </div>
          )}
          {activeTab === 'market' && (
            <div className="flex-1 p-6 space-y-6 overflow-y-auto scrollbar-hide">
              <h1 className="text-3xl font-black text-slate-800 tracking-tight">Today's Bhav</h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-20">
                {[{n:'Soybean', p:5250}, {n:'Gehun', p:2150}, {n:'Gram', p:4800}, {n:'Makka', p:1950}].map((c, i) => (
                  <div key={i} className="p-6 bg-white rounded-[32px] flex justify-between items-center border border-white shadow-xl shadow-slate-100/50 transition-all hover:scale-[1.02]"><span className="font-black text-slate-700 text-lg">{c.n}</span><p className="text-2xl font-black text-emerald-600 tracking-tighter">₹{c.p}</p></div>
                ))}
              </div>
            </div>
          )}
          {activeTab === 'history' && (
            <div className="flex-1 p-6 space-y-6 overflow-y-auto scrollbar-hide">
              <h1 className="text-3xl font-black text-slate-800 tracking-tight">Farm Memory</h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-20">
                {farmHistory.slice(-15).reverse().map((h, i) => (
                  <div key={i} className="p-6 bg-white rounded-[32px] border border-slate-50 shadow-sm animate-in fade-in transition-all hover:shadow-md"><div className="flex items-center gap-3 mb-2 opacity-50"><History size={14} className="text-emerald-500" /><span className="text-[9px] font-black uppercase tracking-widest">{new Date(h.timestamp).toLocaleDateString()}</span></div><p className="text-sm font-black text-slate-800 mb-1">{h.action}</p><p className="text-xs text-slate-500 font-medium line-clamp-2">{h.advice}</p></div>
                ))}
              </div>
            </div>
          )}
          {activeTab === 'copilot' && (
            <div className="flex-1 p-6 space-y-6 overflow-y-auto scrollbar-hide">
              <div className="flex justify-between items-center"><h1 className="text-3xl font-black text-slate-800 tracking-tight">Farm Co-Pilot</h1>{copilotPlan && <button onClick={() => setCopilotPlan(null)} className="text-[10px] font-black text-red-500 uppercase tracking-widest bg-red-50 px-3 py-1.5 rounded-full">Reset Plan</button>}</div>
              {!copilotPlan ? (
                <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-xl animate-in zoom-in duration-500"><div className="p-4 bg-emerald-50 rounded-3xl w-max mb-6 text-emerald-600"><Compass size={32} /></div><h2 className="text-xl font-black text-slate-800 mb-2">Setup Co-Pilot</h2><p className="text-sm text-slate-500 font-medium mb-8 leading-relaxed">Sowing details batayein.</p>
                  <div className="space-y-4">
                    <div className="bg-slate-50 p-4 rounded-3xl border border-slate-100"><label className="text-[10px] font-black text-slate-400 uppercase block mb-2">Crop</label><input id="copilot-crop" defaultValue="Soybean" className="w-full bg-transparent border-none outline-none font-bold text-slate-800" /></div>
                    <div className="bg-slate-50 p-4 rounded-3xl border border-slate-100"><label className="text-[10px] font-black text-slate-400 uppercase block mb-2">Date</label><input id="copilot-date" type="date" className="w-full bg-transparent border-none outline-none font-bold text-slate-800" /></div>
                    <button onClick={() => { const crop = document.getElementById('copilot-crop').value; const date = document.getElementById('copilot-date').value; if (crop && date) generateCoPilotPlan(crop, date); }} className="w-full bg-emerald-600 text-white py-4 rounded-[28px] font-black uppercase tracking-widest shadow-lg active:scale-95">Start Plan</button>
                  </div>
                </div>
              ) : (
                <div className="space-y-6 pb-24">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-amber-50 p-6 rounded-[35px] border border-amber-100 relative group"><div className="flex items-center gap-2 text-amber-700 mb-2"><ShieldAlert size={20} /><h3 className="font-black text-[10px] uppercase">Risks</h3></div><p className="text-sm font-bold text-amber-900/70">{copilotPlan.risks}</p></div>
                    <div className="bg-red-50 p-6 rounded-[35px] border border-red-100 relative"><div className="flex items-center justify-between mb-2"><div className="flex items-center gap-2 text-red-700"><AlertCircle size={20} /><h3 className="font-black text-[10px] uppercase">Alerts</h3></div><button onClick={triggerSMSAlert} disabled={smsStatus === "sending"} className="p-2 bg-white rounded-full shadow-sm"><Smartphone size={14} /></button></div><p className="text-sm font-bold text-red-900/70">{copilotPlan.alerts}</p></div>
                  </div>
                  <h2 className="text-xl font-black text-slate-800 px-2 flex items-center gap-2"><Calendar size={20} className="text-emerald-500" /> Roadmap</h2>
                  <div className="space-y-4">{copilotPlan.plan.map((step, idx) => (<div key={idx} className="bg-white p-6 rounded-[35px] border border-slate-100 shadow-sm flex gap-5 animate-in slide-in-from-bottom duration-500" style={{ animationDelay: `${idx * 100}ms` }}><div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center font-black shrink-0 text-xs">W{step.week}</div><div className="flex-1"><p className="text-sm font-bold text-slate-700">{step.advice}</p></div></div>))}</div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <footer className="w-full flex justify-center bg-white/95 backdrop-blur-xl border-t border-slate-100 shrink-0 z-20">
        <div className="max-w-4xl w-full px-10 py-4 pb-8 flex justify-between items-center">
          {[
            { id: 'chat', icon: MessageSquare, label: 'Vision AI' },
            { id: 'market', icon: TrendingUp, label: 'Prices' },
            { id: 'history', icon: LayoutDashboard, label: 'History' },
            { id: 'copilot', icon: Compass, label: 'Co-Pilot' }
          ].map(t => (
            <button key={t.id} onClick={() => setActiveTab(t.id)} className={`flex flex-col items-center gap-1 relative transition-all active:scale-90 ${activeTab === t.id ? 'text-emerald-600' : 'text-slate-300'}`}>
              {activeTab === t.id && <span className="absolute -top-3 w-1 h-1 rounded-full bg-emerald-500 animate-pulse" />}
              <t.icon size={22} strokeWidth={activeTab === t.id ? 2.5 : 2} />
              <span className="text-[9px] font-black uppercase tracking-widest">{t.label}</span>
            </button>
          ))}
        </div>
      </footer>

      {isVoiceMode && (
        <div className="fixed inset-0 z-[100] bg-slate-950/98 backdrop-blur-3xl flex flex-col animate-in fade-in zoom-in duration-300 overflow-hidden">
          <div className="absolute top-1/4 left-1/4 w-64 h-64 bg-emerald-500/10 rounded-full blur-[100px] animate-pulse" />
          <div className="flex justify-end relative z-10 p-6 sm:p-10"><button onClick={stopVoiceMode} className="p-4 bg-white/5 border border-white/10 text-white rounded-[24px] active:scale-90 transition-transform"><X size={28} /></button></div>
          <div className="flex-1 flex flex-col items-center justify-center space-y-16 sm:space-y-24 relative z-10 px-6 text-center">
            <div className="relative flex items-center justify-center">
              {[...Array(4)].map((_, i) => (<div key={i} className="absolute rounded-full border border-emerald-400/20" style={{ width: `${140 + (volume * 3) + (i * 60)}px`, height: `${140 + (volume * 3) + (i * 60)}px`, opacity: 1 - (i * 0.2), transition: 'all 0.05s linear' }} />))}
              <div className={`p-12 sm:p-16 rounded-[45px] bg-white text-emerald-600 shadow-2xl transition-all border-[12px] border-emerald-50/10 ${volume > 5 ? 'scale-110' : 'scale-100'}`}><Mic size={60} /></div>
            </div>
            <div className="w-full max-w-2xl bg-white/5 p-10 rounded-[45px] border border-white/10 backdrop-blur-md shadow-3xl"><h2 className="text-white text-2xl sm:text-4xl font-black italic tracking-tighter leading-tight drop-shadow-xl min-h-[1.2em] text-center">{transcript || "Namaste, Sun raha hoon..."}</h2></div>
          </div>
          <div className="pb-16 flex justify-center relative z-10"><button onClick={stopVoiceMode} className="w-24 h-24 bg-red-500 text-white rounded-[32px] shadow-2xl active:scale-90 transition-all flex items-center justify-center"><PhoneOff size={36} /></button></div>
        </div>
      )}
    </div>
  );
};

// Simple Error Boundary
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('App Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '2rem', textAlign: 'center', fontFamily: 'system-ui' }}>
          <h1>Something went wrong.</h1>
          <p>Please refresh the page.</p>
        </div>
      );
    }
    return this.props.children;
  }
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

export default App;