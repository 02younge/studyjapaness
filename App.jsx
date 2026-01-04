import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Plus, 
  BookOpen, 
  RotateCcw, 
  Volume2, 
  CheckCircle2, 
  Trash2, 
  Calendar,
  Layers,
  Search,
  Sparkles,
  Loader2,
  X,
  Settings,
  Bell,
  BellOff,
  Clock,
  Check,
  BarChart3,
  Flame,
  Ear,
  Tag as TagIcon,
  MessageCircle,
  BookText,
  Send,
  User,
  Bot,
  Bookmark,
  ExternalLink,
  Edit3,
  Save,
  Link as LinkIcon,
  TrendingUp,
  Heart,
  Cloud,
  LogOut,
  LogIn
} from 'lucide-react';

// Firebase imports
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithCustomToken, 
  signInAnonymously, 
  onAuthStateChanged, 
  GoogleAuthProvider, 
  signInWithPopup,
  signOut 
} from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  setDoc, 
  getDoc, 
  collection, 
  query, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc 
} from 'firebase/firestore';

// --- Global Config & Initialization ---
const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'jp-study-pro-v1';
const apiKey = ""; // Runtime provides the key

const App = () => {
  // --- Auth State ---
  const [user, setUser] = useState(null);
  
  // --- State Management ---
  const [cards, setCards] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [activeTab, setActiveTab] = useState('list');
  const [searchTerm, setSearchTerm] = useState('');
  const [reviewStack, setReviewStack] = useState([]);
  const [currentReviewIdx, setCurrentReviewIdx] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiModalContent, setAiModalContent] = useState(null);
  const [listeningMode, setListeningMode] = useState(false);
  const [streak, setStreak] = useState(0);
  const [lastStudyDate, setLastStudyDate] = useState(null);

  // AI Chat & Reading
  const [chatScenario, setChatScenario] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [userInput, setUserInput] = useState("");
  const chatEndRef = useRef(null);
  const [aiReadingStory, setAiReadingStory] = useState(null);

  // Bookmark & Settings
  const [showBookmarkForm, setShowBookmarkForm] = useState(false);
  const [newBookmark, setNewBookmark] = useState({ title: '', url: '', note: '' });
  const [editingBookmarkId, setEditingBookmarkId] = useState(null);
  const [notifSettings, setNotifSettings] = useState({ enabled: false, time: "09:00", lastNotifiedDate: null });
  const [showSettings, setShowSettings] = useState(false);

  // New Card Form
  const [newCard, setNewCard] = useState({ japanese: '', reading: '', meaning: '', tag: '일상', autoExtract: true });

  const categories = ['일상', '여행', '비즈니스', '시험', '애니/드라마', '기타'];
  const scenarios = [
    { id: 'restaurant', name: '식당에서 주문하기', icon: '🍱' },
    { id: 'airport', name: '공항 체크인', icon: '✈️' },
    { id: 'hotel', name: '호텔 체크인', icon: '🏨' },
    { id: 'convenience', name: '편의점에서', icon: '🏪' },
    { id: 'friend', name: '친구와 카페에서', icon: '☕' }
  ];

  // --- Auth Initializers ---
  useEffect(() => {
    const initAuth = async () => {
      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        await signInWithCustomToken(auth, __initial_auth_token);
      } else {
        // 이미 로그인이 되어있는지 확인하고 안되어있을때만 익명 로그인
        if (!auth.currentUser) {
          await signInAnonymously(auth);
        }
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  // --- Firestore Realtime Sync (RULE 1, 2) ---
  useEffect(() => {
    if (!user) return;

    // RULE 1: Strict paths used. RULE 2: Simple queries used.
    const cardsCol = collection(db, 'artifacts', appId, 'users', user.uid, 'cards');
    const unsubCards = onSnapshot(cardsCol, (snapshot) => {
      const cardList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setCards(cardList.sort((a, b) => b.createdAt - a.createdAt));
    }, (err) => console.error("Sync cards error:", err));

    const bookmarksCol = collection(db, 'artifacts', appId, 'users', user.uid, 'bookmarks');
    const unsubBookmarks = onSnapshot(bookmarksCol, (snapshot) => {
      const bookmarkList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setBookmarks(bookmarkList.sort((a, b) => b.createdAt - a.createdAt));
    }, (err) => console.error("Sync bookmarks error:", err));

    const userDocRef = doc(db, 'artifacts', appId, 'users', user.uid, 'profile', 'data');
    const unsubProfile = onSnapshot(userDocRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setStreak(data.streak || 0);
        setLastStudyDate(data.lastStudyDate || null);
        if (data.notifSettings) setNotifSettings(data.notifSettings);
      }
    });

    return () => {
      unsubCards();
      unsubBookmarks();
      unsubProfile();
    };
  }, [user]);

  // --- Login/Logout Actions ---
  const loginWithGoogle = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      setShowSettings(false);
    } catch (error) {
      console.error("Google Login Error:", error);
      alert("로그인 중 오류가 발생했습니다.");
    }
  };

  const handleLogout = async () => {
    if (window.confirm("로그아웃 하시겠습니까? 다시 로그인하면 이전 기록을 불러올 수 있습니다.")) {
      await signOut(auth);
      await signInAnonymously(auth);
      setShowSettings(false);
    }
  };

  // --- Streak Update ---
  const updateStreak = async () => {
    if (!user) return;
    const today = new Date().toDateString();
    if (lastStudyDate === today) return;

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toDateString();
    
    let newStreak = streak;
    if (lastStudyDate === yesterdayStr) {
      newStreak += 1;
    } else {
      newStreak = 1;
    }

    const userDocRef = doc(db, 'artifacts', appId, 'users', user.uid, 'profile', 'data');
    await setDoc(userDocRef, { streak: newStreak, lastStudyDate: today }, { merge: true });
  };

  // --- Gemini API (LLM Features) ---
  const callGemini = async (prompt, isJson = false) => {
    setIsAiLoading(true);
    let delay = 1000;
    for (let i = 0; i < 5; i++) {
      try {
        const payload = {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: isJson ? { responseMimeType: "application/json" } : undefined
        };
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
        );
        if (!response.ok) throw new Error('API Fail');
        const data = await response.json();
        setIsAiLoading(false);
        return data.candidates?.[0]?.content?.parts?.[0]?.text;
      } catch (error) {
        if (i === 4) { setIsAiLoading(false); return null; }
        await new Promise(r => setTimeout(r, delay));
        delay *= 2;
      }
    }
  };

  const getDailyRecommendation = async () => {
    const prompt = `Generate a useful daily Japanese sentence for a learner. Return JSON: { "japanese": "...", "reading": "...", "meaning": "..." }`;
    const result = await callGemini(prompt, true);
    if (result) {
      const parsed = JSON.parse(result);
      setNewCard({ ...parsed, tag: '일상', autoExtract: true });
      setActiveTab('add');
    }
  };

  const generateWithAi = async () => {
    if (!newCard.meaning) return;
    const prompt = `Translate to natural Japanese. Korean: "${newCard.meaning}". JSON: { "japanese": "...", "reading": "...", "meaning": "${newCard.meaning}" }`;
    const result = await callGemini(prompt, true);
    if (result) {
      const parsed = JSON.parse(result);
      setNewCard({ ...newCard, japanese: parsed.japanese, reading: parsed.reading });
    }
  };

  const extractWordsFromAi = async (japanese, meaning) => {
    const prompt = `Extract vocabulary from: "${japanese}" (${meaning}). JSON: { "words": [{ "japanese": "...", "reading": "...", "meaning": "..." }] }`;
    const result = await callGemini(prompt, true);
    return result ? JSON.parse(result).words || [] : [];
  };

  // --- Firestore CRUD ---
  const speak = (text) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = 0.85;
    window.speechSynthesis.speak(utterance);
  };

  const addCard = async (e) => {
    e.preventDefault();
    if (!newCard.japanese || !newCard.meaning || !user) return;
    setIsAiLoading(true);
    const cardsCol = collection(db, 'artifacts', appId, 'users', user.uid, 'cards');
    const mainCardData = { ...newCard, level: 0, nextReview: Date.now() + 86400000, createdAt: Date.now(), isWord: false };
    await addDoc(cardsCol, mainCardData);
    if (newCard.autoExtract) {
      const words = await extractWordsFromAi(newCard.japanese, newCard.meaning);
      for (const w of words) {
        if (!cards.some(c => c.japanese === w.japanese)) {
          await addDoc(cardsCol, { ...w, tag: newCard.tag, level: 0, nextReview: Date.now() + 86400000, createdAt: Date.now(), isWord: true });
        }
      }
    }
    setIsAiLoading(false);
    setNewCard({ japanese: '', reading: '', meaning: '', tag: '일상', autoExtract: true });
    setActiveTab('list');
  };

  const deleteCard = async (id) => {
    if (!user) return;
    await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'cards', id));
  };

  const handleReviewResult = async (isSuccess) => {
    if (!user) return;
    const card = reviewStack[currentReviewIdx];
    const srsIntervals = [1, 3, 7, 14, 30, 90];
    const nextLevel = isSuccess ? Math.min(card.level + 1, 5) : 0;
    await updateDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'cards', card.id), {
      level: nextLevel,
      nextReview: Date.now() + (srsIntervals[nextLevel] * 86400000)
    });
    if (currentReviewIdx + 1 < reviewStack.length) {
      setCurrentReviewIdx(currentReviewIdx + 1);
      setShowAnswer(false);
    } else {
      await updateStreak();
      setActiveTab('stats');
    }
  };

  const startReview = () => {
    const dueCards = cards.filter(card => card.nextReview <= Date.now());
    if (dueCards.length === 0) return;
    setReviewStack([...dueCards].sort(() => Math.random() - 0.5));
    setCurrentReviewIdx(0);
    setShowAnswer(false);
    setActiveTab('review');
  };

  const filteredCards = useMemo(() => cards.filter(c => c.japanese.includes(searchTerm) || c.meaning.includes(searchTerm)), [cards, searchTerm]);
  const dueCount = cards.filter(card => card.nextReview <= Date.now()).length;
  const levelData = useMemo(() => {
    const data = [0, 0, 0, 0, 0, 0];
    cards.forEach(c => data[Math.min(c.level, 5)]++);
    return data;
  }, [cards]);

  return (
    <div className="min-h-screen bg-[#FFFDF7] text-slate-800 font-sans pb-28 selection:bg-pink-100">
      {/* Loading Overlay */}
      {(!user || isAiLoading) && (
        <div className="fixed inset-0 bg-white/90 backdrop-blur-md z-[100] flex flex-col items-center justify-center animate-in fade-in">
          <div className="w-20 h-20 bg-pink-100 rounded-full flex items-center justify-center animate-bounce mb-4">
            <span className="text-4xl">{!user ? '☁️' : '🐱'}</span>
          </div>
          <p className="text-lg font-bold text-pink-600 animate-pulse">
            {!user ? '클라우드 연동 중...' : '냥이가 정보를 가져오는 중...'}
          </p>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-pink-100 px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-2">
          <div className="bg-pink-400 p-2 rounded-2xl text-white shadow-md">
            <span className="text-xl">🐶</span>
          </div>
          <h1 className="text-xl font-black text-pink-600 tracking-tight">닛포리 일어</h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-orange-100 text-orange-600 px-4 py-1.5 rounded-full text-sm font-black border border-orange-200">
            <Flame size={16} fill="currentColor" /> {streak}일
          </div>
          <button onClick={() => setShowSettings(true)} className="p-1 rounded-full overflow-hidden border-2 border-pink-200 active:scale-95 transition-all">
            {user?.photoURL ? (
              <img src={user.photoURL} alt="Profile" className="w-8 h-8 rounded-full" />
            ) : (
              <div className="w-8 h-8 bg-pink-50 flex items-center justify-center text-pink-300">
                <User size={20} />
              </div>
            )}
          </button>
        </div>
      </header>

      {/* Settings Modal (Account Management) */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[95] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-[3rem] p-8 shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-center mb-8">
              <h3 className="text-2xl font-black flex items-center gap-2">
                <Settings className="text-slate-400" /> 내 계정
              </h3>
              <button onClick={() => setShowSettings(false)} className="p-2 hover:bg-slate-100 rounded-full transition-colors"><X size={20} /></button>
            </div>
            
            <div className="space-y-6 flex flex-col items-center">
              {user?.isAnonymous === false ? (
                <div className="w-full text-center space-y-4">
                  <div className="relative inline-block">
                    <img src={user.photoURL} className="w-20 h-20 rounded-full border-4 border-pink-100 shadow-md" alt="profile" />
                    <div className="absolute -bottom-1 -right-1 bg-pink-500 text-white p-1 rounded-full border-2 border-white">
                      <Check size={12} strokeWidth={4} />
                    </div>
                  </div>
                  <div>
                    <p className="font-black text-xl">{user.displayName}님</p>
                    <p className="text-xs text-slate-400">{user.email}</p>
                  </div>
                  <button onClick={handleLogout} className="w-full bg-slate-100 text-slate-500 py-4 rounded-2xl font-bold flex items-center justify-center gap-2 active:bg-slate-200">
                    <LogOut size={18} /> 로그아웃
                  </button>
                </div>
              ) : (
                <div className="w-full space-y-4 text-center">
                  <div className="bg-pink-50 p-6 rounded-[2rem] border-2 border-pink-100 inline-block mb-2">
                    <Cloud className="text-pink-400 w-12 h-12 mx-auto mb-2" />
                    <p className="text-sm font-bold text-pink-600">지금 로그인하고<br/>데이터를 안전하게 동기화하세요!</p>
                  </div>
                  
                  <button 
                    onClick={loginWithGoogle}
                    className="w-full bg-white border-2 border-slate-100 py-4 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-slate-50 active:scale-95 transition-all shadow-sm"
                  >
                    <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-5 h-5" alt="google" />
                    Google로 로그인
                  </button>
                  
                  <div className="relative py-2">
                    <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-100"></div></div>
                    <span className="relative bg-white px-3 text-[10px] font-black text-slate-300 uppercase tracking-widest">or</span>
                  </div>

                  <button className="w-full bg-[#FEE500] text-[#3c1e1e] py-4 rounded-2xl font-bold flex items-center justify-center gap-3 active:scale-95 transition-all shadow-sm opacity-50 cursor-not-allowed">
                    <MessageCircle size={18} fill="currentColor" /> 카카오로 로그인 (준비 중)
                  </button>
                </div>
              )}
              
              <button 
                onClick={() => setShowSettings(false)}
                className="w-full text-slate-300 py-2 font-bold text-sm"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Modal */}
      {aiModalContent && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[90] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-[2.5rem] p-8 shadow-2xl max-h-[80vh] overflow-y-auto relative animate-in zoom-in-95">
            <div className="flex justify-between items-center mb-6 sticky top-0 bg-white py-2 border-b z-10">
              <h3 className="text-2xl font-black text-indigo-600 flex items-center gap-2"><Sparkles size={24} /> {aiModalContent.title}</h3>
              <button onClick={() => setAiModalContent(null)} className="p-2 hover:bg-slate-100 rounded-full transition-colors"><X size={24} /></button>
            </div>
            <div className="text-slate-700 leading-relaxed whitespace-pre-wrap text-lg font-medium">{aiModalContent.body}</div>
          </div>
        </div>
      )}

      {/* Main Tabs (List, Review, Stats, etc.) */}
      <main className="max-w-md mx-auto p-6">
        {activeTab === 'list' && (
          <div className="space-y-5 animate-in fade-in">
            {/* Review Waiting Card */}
            <div className="bg-white p-6 rounded-[2.5rem] shadow-lg shadow-pink-100/50 border-2 border-pink-50 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-pink-50 rounded-full flex items-center justify-center text-3xl">🐰</div>
                <div>
                  <p className="text-slate-400 text-xs font-bold mb-0.5">오늘의 복습</p>
                  <h2 className="text-3xl font-black text-slate-800">{dueCount}<span className="text-sm font-medium text-slate-400 ml-1">개</span></h2>
                </div>
              </div>
              <button 
                onClick={startReview}
                disabled={dueCount === 0}
                className={`px-6 py-4 rounded-2xl font-black shadow-lg transition-all ${dueCount > 0 ? 'bg-pink-500 text-white shadow-pink-200 active:scale-95' : 'bg-slate-100 text-slate-300 shadow-none'}`}
              >
                시작!
              </button>
            </div>

            {/* Daily Recommendation */}
            <div className="bg-[#FFF5F8] p-4 rounded-[2rem] border border-pink-100 flex items-center gap-3 shadow-sm">
              <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center text-2xl shadow-sm">🐱</div>
              <div className="flex-1">
                <p className="text-[10px] font-black text-pink-400 uppercase tracking-widest">Daily Pick</p>
                <p className="text-sm font-bold text-slate-700">새로운 표현을 배울까요?</p>
              </div>
              <button 
                onClick={getDailyRecommendation}
                className="bg-white text-pink-500 px-4 py-2 rounded-xl text-xs font-black border border-pink-200 shadow-sm active:scale-95 transition-all"
              >
                ✨ 추천받기
              </button>
            </div>

            {/* Action Grid */}
            <div className="grid grid-cols-2 gap-3">
              <button onClick={() => setActiveTab('chat-select')} className="bg-white p-4 rounded-3xl border-2 border-indigo-50 flex items-center gap-3 hover:border-indigo-100 transition-all shadow-sm active:scale-95">
                <span className="text-2xl">💬</span>
                <span className="font-bold text-sm text-indigo-600">AI 회화</span>
              </button>
              <button onClick={() => setActiveTab('bookmarks')} className="bg-white p-4 rounded-3xl border-2 border-amber-50 flex items-center gap-3 hover:border-amber-100 transition-all shadow-sm active:scale-95">
                <span className="text-2xl">🔖</span>
                <span className="font-bold text-sm text-amber-600">북마크</span>
              </button>
            </div>

            {/* Search */}
            <div className="relative group">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-pink-200" size={18} />
              <input 
                type="text" 
                placeholder="단어 검색..." 
                className="w-full pl-12 pr-6 py-4 bg-white border-2 border-pink-50 rounded-2xl outline-none focus:border-pink-200 transition-all shadow-sm font-medium text-sm"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>

            {/* List */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 px-2">
                <span className="text-xl">📚</span>
                <h3 className="font-black text-slate-400 text-xs uppercase tracking-widest">내 학습 리스트 ({filteredCards.length})</h3>
              </div>
              {filteredCards.map(card => (
                <div key={card.id} className="bg-white p-5 rounded-[2rem] border border-pink-50 shadow-sm relative group overflow-hidden">
                  <div className="flex justify-between items-start mb-2">
                    <span className={`text-[9px] font-black px-2 py-0.5 rounded-lg ${card.isWord ? 'bg-amber-100 text-amber-600' : 'bg-pink-100 text-pink-600'}`}>{card.isWord ? '단어' : '문장'}</span>
                    <button onClick={() => deleteCard(card.id)} className="text-slate-200 hover:text-red-400"><Trash2 size={16} /></button>
                  </div>
                  <div className="flex justify-between items-end">
                    <div className="flex-1">
                      <div className="text-[10px] text-pink-300 font-bold mb-0.5">{card.reading}</div>
                      <div className="font-black text-slate-800 text-xl leading-tight">{card.japanese}</div>
                      <div className="text-slate-500 font-medium mt-1 text-sm">{card.meaning}</div>
                    </div>
                    <button onClick={() => speak(card.japanese)} className="p-3 bg-pink-50 text-pink-500 rounded-2xl active:scale-90 shadow-sm"><Volume2 size={20} /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab: Add */}
        {activeTab === 'add' && (
          <div className="bg-white p-8 rounded-[3rem] shadow-xl border-2 border-pink-50 animate-in slide-in-from-bottom-8">
            <div className="flex flex-col items-center mb-6">
              <div className="text-5xl mb-2">🐶</div>
              <h2 className="text-xl font-black text-slate-700">새로운 지식을 쌓아요!</h2>
            </div>
            <form onSubmit={addCard} className="space-y-4">
              <div className="flex gap-2">
                <input type="text" required placeholder="뜻 입력..." className="flex-1 p-4 bg-pink-50/30 border-none rounded-2xl outline-none font-bold" value={newCard.meaning} onChange={e => setNewCard({...newCard, meaning: e.target.value})} />
                <button type="button" onClick={generateWithAi} className="bg-white border-2 border-pink-200 text-pink-500 px-4 rounded-2xl font-black text-xs active:scale-95 transition-all">✨ AI</button>
              </div>
              <input type="text" required placeholder="일본어..." className="w-full p-5 bg-pink-50/30 border-none rounded-2xl outline-none font-black text-2xl" value={newCard.japanese} onChange={e => setNewCard({...newCard, japanese: e.target.value})} />
              <input type="text" placeholder="요미가나..." className="w-full p-4 bg-pink-50/30 border-none rounded-2xl outline-none font-medium" value={newCard.reading} onChange={e => setNewCard({...newCard, reading: e.target.value})} />
              <button type="submit" className="w-full bg-pink-500 text-white py-5 rounded-[2rem] font-black shadow-lg text-lg active:scale-95 transition-all">저장하기</button>
              <button type="button" onClick={() => setActiveTab('list')} className="w-full text-slate-300 font-bold text-sm py-2">돌아가기</button>
            </form>
          </div>
        )}

        {/* Tab: Review */}
        {activeTab === 'review' && reviewStack.length > 0 && (
          <div className="space-y-6 animate-in zoom-in-95">
            <div className="flex justify-between items-center px-2">
              <span className="text-xs font-black text-pink-500 bg-pink-50 px-4 py-2 rounded-full">{currentReviewIdx + 1} / {reviewStack.length}</span>
              <button onClick={() => setListeningMode(!listeningMode)} className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-black transition-all shadow-sm ${listeningMode ? 'bg-orange-400 text-white' : 'bg-white text-slate-400 border border-slate-100'}`}><Ear size={14} /> {listeningMode ? '소리 집중' : '눈으로'}</button>
            </div>
            <div className={`min-h-[400px] bg-white rounded-[3.5rem] shadow-2xl flex flex-col items-center justify-center p-10 text-center relative border-4 ${showAnswer ? 'border-pink-100' : 'border-pink-50/50'}`} onClick={() => !showAnswer && setShowAnswer(true)}>
              <div className="absolute top-8 right-8"><button onClick={(e) => { e.stopPropagation(); speak(reviewStack[currentReviewIdx].japanese); }} className="p-4 bg-pink-50 text-pink-500 rounded-full active:scale-90 shadow-sm"><Volume2 size={28} /></button></div>
              <h2 className="text-4xl font-black text-slate-800 break-all leading-tight">{reviewStack[currentReviewIdx].japanese}</h2>
              {showAnswer && <p className="text-xl text-pink-400 font-black mt-4">{reviewStack[currentReviewIdx].reading}</p>}
              <div className="mt-12 pt-8 border-t-2 border-pink-50 w-full flex flex-col items-center justify-center min-h-[100px]">{!showAnswer ? <div className="text-pink-200 font-black animate-pulse">터치해서 정답 확인</div> : <div className="text-3xl font-black text-slate-700">{reviewStack[currentReviewIdx].meaning}</div>}</div>
            </div>
            {showAnswer && (
              <div className="grid grid-cols-2 gap-4 animate-in slide-in-from-bottom-4">
                <button onClick={() => handleReviewResult(false)} className="bg-white border-2 border-slate-100 text-slate-400 py-6 rounded-[2.5rem] font-black active:bg-slate-50 transition-all">다시볼래요</button>
                <button onClick={() => handleReviewResult(true)} className="bg-green-400 text-white py-6 rounded-[2.5rem] font-black shadow-xl active:scale-95 transition-all">완벽해요!</button>
              </div>
            )}
          </div>
        )}

        {/* Tab: Stats */}
        {activeTab === 'stats' && (
          <div className="space-y-6 animate-in fade-in">
             <div className="flex items-center justify-between px-2">
              <h2 className="text-2xl font-black text-slate-700 flex items-center gap-2">🐾 내 성장 일기</h2>
              <button onClick={() => setActiveTab('list')} className="text-pink-400 font-bold text-sm bg-pink-50 px-4 py-2 rounded-xl">홈으로</button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white p-6 rounded-[2rem] border border-pink-50 shadow-sm"><p className="text-[10px] font-black text-slate-300 uppercase mb-1">총 문장</p><p className="text-4xl font-black text-slate-800">{cards.length}</p></div>
              <div className="bg-pink-500 p-6 rounded-[2rem] shadow-lg text-white relative overflow-hidden"><p className="text-pink-100 text-[10px] font-black uppercase mb-1">연속 학습</p><p className="text-4xl font-black">{streak}일</p><Heart className="absolute -right-2 -bottom-2 text-white/20 w-16 h-16 fill-current" /></div>
            </div>
            <div className="bg-white p-8 rounded-[3rem] border border-pink-50 shadow-sm">
              <h3 className="font-black text-slate-800 mb-6 flex items-center gap-2">📊 숙련도 분포</h3>
              <div className="space-y-4">
                {['초보', '1단계', '2단계', '3단계', '4단계', '마스터'].map((label, lv) => (
                  <div key={lv} className="space-y-1">
                    <div className="flex justify-between text-[10px] font-black text-slate-400 px-1"><span>{label}</span><span>{levelData[lv]}개</span></div>
                    <div className="h-2.5 bg-slate-50 rounded-full overflow-hidden flex"><div className="h-full bg-pink-400 transition-all" style={{ width: `${(levelData[lv] / (Math.max(...levelData) || 1)) * 100}%` }} /></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Navigation */}
      {!['review', 'chat'].includes(activeTab) && (
        <nav className="fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-2xl border-t border-pink-50 flex justify-around items-center px-8 py-5 z-50 rounded-t-[3rem] shadow-[0_-10px_40px_rgba(255,182,193,0.15)]">
          <button onClick={() => setActiveTab('list')} className={`flex flex-col items-center gap-1.5 transition-all ${activeTab === 'list' ? 'text-pink-500 scale-110' : 'text-slate-300'}`}>
            <Layers size={24} strokeWidth={3} />
            <span className="text-[10px] font-black uppercase">목록</span>
          </button>
          <button onClick={() => setActiveTab('add')} className="flex flex-col items-center -mt-14 group">
            <div className={`bg-pink-500 text-white p-5 rounded-full shadow-2xl ring-8 ring-white transition-all active:scale-90 ${activeTab === 'add' ? 'bg-pink-600' : ''}`}><Plus size={32} strokeWidth={4} /></div>
          </button>
          <button onClick={() => setActiveTab('stats')} className={`flex flex-col items-center gap-1.5 transition-all ${activeTab === 'stats' ? 'text-pink-500 scale-110' : 'text-slate-300'}`}>
            <BarChart3 size={24} strokeWidth={3} />
            <span className="text-[10px] font-black uppercase">데이터</span>
          </button>
        </nav>
      )}
    </div>
  );
};

export default App;
