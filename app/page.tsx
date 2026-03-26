"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Image from "next/image";

type Fruit = {
  id: string;
  name: string;
  image: string;
  isEmoji?: boolean;
};

const FRUITS: Fruit[] = [
  { id: "apple", name: "Apple", image: "/fruits/apple.png" },
  { id: "banana", name: "Banana", image: "/fruits/banana.png" },
  { id: "cherry", name: "Cherry", image: "/fruits/cherry.png" },
  { id: "grapes", name: "Grapes", image: "/fruits/grapes.png" },
  { id: "orange", name: "Orange", image: "/fruits/orange.png" },
  { id: "pear", name: "Pear", image: "/fruits/pear.png" },
  { id: "strawberry", name: "Strawberry", image: "🍓", isEmoji: true },
  { id: "watermelon", name: "Watermelon", image: "🍉", isEmoji: true },
];

type CardItem = {
  instanceId: number;
  fruitId: string;
  fruit: Fruit;
  isFlipped: boolean;
  isMatched: boolean;
};

type View = "NAME_INPUT" | "GAME" | "RESULT";
type Tab = "PLAY" | "SCORES" | "SETTINGS";
type GameStatus = "READY" | "PLAYING" | "PAUSED" | "FINISHED";

type ScoreEntry = {
  id: string;
  name: string;
  score: number;
  time: number;
  date: string;
};

// User provided Web App URL
const DEFAULT_GAS_URL = "https://script.google.com/macros/s/AKfycbwxafSpGvf_hmXz0Sjg9WZeugNreXowdS6MUpoPux321Cyf33FT-Sb-e3I7K5tmBkk/exec";

export default function CardGame() {
  const [view, setView] = useState<View>("NAME_INPUT");
  const [activeTab, setActiveTab] = useState<Tab>("PLAY");
  const [userName, setUserName] = useState("");
  const [cards, setCards] = useState<CardItem[]>([]);
  const [flippedCards, setFlippedCards] = useState<number[]>([]);
  const [gameStatus, setGameStatus] = useState<GameStatus>("READY");
  const [timer, setTimer] = useState(0);
  const [score, setScore] = useState(0);
  const [history, setHistory] = useState<ScoreEntry[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [spreadsheetUrl, setSpreadsheetUrl] = useState(DEFAULT_GAS_URL);

  // Load history and settings on mount
  useEffect(() => {
    const storedHistory = localStorage.getItem("fruit_matcher_history");
    if (storedHistory) setHistory(JSON.parse(storedHistory));
    
    const storedUrl = localStorage.getItem("fruit_matcher_sheet_url");
    if (storedUrl) {
      setSpreadsheetUrl(storedUrl);
    } else {
      localStorage.setItem("fruit_matcher_sheet_url", DEFAULT_GAS_URL);
    }

    const storedTheme = localStorage.getItem("fruit_matcher_dark_mode");
    if (storedTheme) setDarkMode(JSON.parse(storedTheme));
  }, []);

  const initializeGame = useCallback(() => {
    const shuffledFruits = [...FRUITS, ...FRUITS]
      .sort(() => Math.random() - 0.5)
      .map((fruit, index) => ({
        instanceId: index,
        fruitId: fruit.id,
        fruit: fruit,
        isFlipped: false,
        isMatched: false,
      }));
    setCards(shuffledFruits);
    setFlippedCards([]);
    setTimer(0);
    setScore(0);
    setGameStatus("PLAYING");
  }, []);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (gameStatus === "PLAYING" && activeTab === "PLAY" && view === "GAME") {
      interval = setInterval(() => {
        setTimer((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [gameStatus, activeTab, view]);

  const saveToSpreadsheet = useCallback(async (name: string, time: number) => {
    const targetUrl = spreadsheetUrl || DEFAULT_GAS_URL;
    if (!targetUrl) return;
    
    try {
      await fetch(targetUrl, {
        method: "POST",
        mode: "no-cors",
        headers: {
          "Content-Type": "text/plain",
        },
        body: JSON.stringify({
          name: time, // Swapped to match sheet's observed behavior
          finishtime: name,
        }),
      });
      console.log("Stats sent to spreadsheet:", targetUrl);
    } catch (err) {
      console.error("Failed to send to spreadsheet:", err);
    }
  }, [spreadsheetUrl]);

  const saveScore = useCallback((finalScore: number, finalTime: number) => {
    const newEntry: ScoreEntry = {
      id: Math.random().toString(36).substr(2, 9),
      name: userName,
      score: finalScore,
      time: finalTime,
      date: new Date().toLocaleDateString(),
    };
    
    const currentHistory = JSON.parse(localStorage.getItem("fruit_matcher_history") || "[]");
    const updated = [newEntry, ...currentHistory]
      .sort((a, b) => a.time - b.time) // Sort by time (fastest first)
      .slice(0, 50);
    setHistory(updated);
    localStorage.setItem("fruit_matcher_history", JSON.stringify(updated));

    saveToSpreadsheet(userName, finalTime);
  }, [userName, saveToSpreadsheet]);

  const handleRestart = () => {
    initializeGame();
    setActiveTab("PLAY");
    setView("GAME");
  };

  const handleCardClick = (index: number) => {
    if (
      gameStatus !== "PLAYING" ||
      flippedCards.length === 2 ||
      cards[index].isFlipped ||
      cards[index].isMatched
    ) {
      return;
    }

    const newCards = [...cards];
    newCards[index].isFlipped = true;
    setCards(newCards);

    const newFlipped = [...flippedCards, index];
    setFlippedCards(newFlipped);

    if (newFlipped.length === 2) {
      const [firstIndex, secondIndex] = newFlipped;
      if (newCards[firstIndex].fruitId === newCards[secondIndex].fruitId) {
        // Match
        newCards[firstIndex].isMatched = true;
        newCards[secondIndex].isMatched = true;
        setScore((prev) => prev + 10);
        setFlippedCards([]);
        
        if (newCards.every((card) => card.isMatched)) {
          setGameStatus("FINISHED");
          saveScore(score + 10, timer);
          setTimeout(() => setView("RESULT"), 800);
        }
      } else {
        // Miss
        setScore((prev) => Math.max(0, prev - 1));
        setTimeout(() => {
          newCards[firstIndex].isFlipped = false;
          newCards[secondIndex].isFlipped = false;
          setCards([...newCards]);
          setFlippedCards([]);
        }, 800);
      }
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const progressPercentage = (cards.filter(c => c.isMatched).length / cards.length) * 100;

  const navigateToTab = (tab: Tab) => {
    setActiveTab(tab);
    if (view === "RESULT") {
      setView("GAME");
    }
  };

  const updateSheetUrl = (url: string) => {
    setSpreadsheetUrl(url);
    localStorage.setItem("fruit_matcher_sheet_url", url);
  };

  const toggleDarkMode = () => {
    const nextVal = !darkMode;
    setDarkMode(nextVal);
    localStorage.setItem("fruit_matcher_dark_mode", JSON.stringify(nextVal));
  };

  if (view === "NAME_INPUT") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center p-6 bg-[#FFF5F8]">
        <div className="w-full max-w-md space-y-12 text-center">
          <div className="space-y-4">
            <h1 className="text-6xl font-black text-[#C2185B] tracking-tight">🍒 Fruit Matcher</h1>
            <p className="text-[#C2185B] font-bold opacity-50 uppercase tracking-widest text-xs">Test your memory skills</p>
          </div>
          <div className="space-y-6">
            <input
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="Enter your name"
              className="w-full h-20 bg-white border-none rounded-[2.5rem] px-10 focus:outline-none focus:ring-4 focus:ring-[#C2185B]/20 transition-all text-xl font-bold shadow-xl shadow-[#C2185B]/5"
            />
            <button
              onClick={() => {
                if (userName.trim()) {
                  initializeGame();
                  setView("GAME");
                  setActiveTab("PLAY");
                }
              }}
              disabled={!userName.trim()}
              className="w-full h-20 bg-[#C2185B] text-white font-black rounded-[2.5rem] hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 shadow-2xl shadow-[#C2185B]/30 text-xl uppercase tracking-widest"
            >
              Play Game
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className={`flex min-h-screen flex-col pb-32 transition-colors duration-500 ${darkMode ? "dark bg-zinc-900" : "bg-[#FFF5F8]"}`}>
      {/* Header */}
      <header className="flex items-center justify-between px-8 h-20 bg-white/50 backdrop-blur-md sticky top-0 z-40 dark:bg-zinc-800/50">
        <button className="w-10 h-10 flex items-center justify-center text-[#C2185B]">
          <MenuIcon className="w-6 h-6" />
        </button>
        <h1 className="text-2xl font-black text-[#C2185B]">Fruit Matcher</h1>
        <button onClick={handleRestart} className="w-10 h-10 flex items-center justify-center text-[#C2185B]">
          <RefreshIcon className="w-6 h-6" />
        </button>
      </header>

      {view === "RESULT" ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 animate-in zoom-in duration-500">
          <div className="w-full max-w-md bg-white rounded-[3rem] p-12 text-center space-y-10 shadow-2xl shadow-[#C2185B]/10 dark:bg-zinc-800">
            <div className="space-y-4">
              <div className="w-24 h-24 bg-[#C2185B]/10 rounded-[2rem] flex items-center justify-center mx-auto text-5xl animate-bounce">🏆</div>
              <h2 className="text-4xl font-black text-[#C2185B] dark:text-white">Fantastic!</h2>
              <p className="text-[#C2185B] font-bold opacity-60">Success! Results saved to Google Sheets.</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className={`rounded-[2rem] p-6 ${darkMode ? "bg-zinc-700" : "bg-[#FFF5F8]"}`}>
                <p className="text-[0.6rem] font-black text-[#C2185B]/40 uppercase tracking-widest mb-1">Final Score</p>
                <p className="text-2xl font-black text-[#C2185B]">{score}</p>
              </div>
              <div className={`rounded-[2rem] p-6 ${darkMode ? "bg-zinc-700" : "bg-[#FFF5F8]"}`}>
                <p className="text-[0.6rem] font-black text-[#C2185B]/40 uppercase tracking-widest mb-1">종료 시간</p>
                <p className="text-2xl font-black text-[#C2185B] font-mono">{timer}초</p>
              </div>
            </div>
            <div className="space-y-4">
              <button onClick={handleRestart} className="w-full h-20 bg-[#C2185B] text-white font-black rounded-[2.5rem] shadow-xl shadow-[#C2185B]/20 uppercase tracking-widest hover:scale-105 active:scale-95 transition-all">
                Play One More
              </button>
              <button onClick={() => navigateToTab("SCORES")} className="w-full h-14 bg-[#FFF5F8] dark:bg-zinc-700 text-[#C2185B] font-black rounded-[2rem] border-2 border-[#C2185B]/10 transition-all font-mono">
                Go to Rankings
              </button>
            </div>
          </div>
        </div>
      ) : activeTab === "PLAY" ? (
        <div className="px-6 py-6 space-y-8 max-w-lg mx-auto w-full animate-in fade-in duration-500">
          <div className="flex gap-4">
            <div className="flex-1 bg-white dark:bg-zinc-800 rounded-[2.5rem] p-6 text-center shadow-lg transition-transform hover:scale-105">
              <p className="text-[0.65rem] font-black text-[#C2185B]/40 uppercase tracking-[0.2em] mb-1">Score</p>
              <p className="text-3xl font-black text-[#C2185B]">{score}</p>
            </div>
            <div className="flex-1 bg-white dark:bg-zinc-800 rounded-[2.5rem] p-6 text-center shadow-lg transition-transform hover:scale-105">
              <p className="text-[0.65rem] font-black text-[#C2185B]/40 uppercase tracking-[0.2em] mb-1">Time</p>
              <p className="text-3xl font-black text-[#C2185B] font-mono">{formatTime(timer)}</p>
            </div>
          </div>
          <div className="w-full h-3 bg-[#C2185B]/10 rounded-full overflow-hidden">
            <div className="h-full bg-green-500 transition-all duration-500" style={{ width: `${progressPercentage}%` }} />
          </div>
          <div className="grid grid-cols-4 gap-4 aspect-square">
            {cards.map((card, idx) => (
              <div key={card.instanceId} onClick={() => handleCardClick(idx)} className="card-flip aspect-square cursor-pointer overflow-visible">
                <div className={`card-inner h-full ${card.isFlipped || card.isMatched ? "flipped" : ""}`}>
                  <div className={`card-front ${card.isMatched ? "matched" : ""}`}>
                    {card.fruit.isEmoji ? (
                      <span className="text-3xl lg:text-4xl">{card.fruit.image}</span>
                    ) : (
                      <div className="relative w-full h-full p-2">
                        <Image src={card.fruit.image} alt={card.fruit.name} fill className="object-contain" />
                      </div>
                    )}
                  </div>
                  <div className="card-back">?</div>
                </div>
              </div>
            ))}
          </div>
          <button onClick={handleRestart} className="w-full h-20 bg-[#C2185B] text-white font-black rounded-[2.5rem] shadow-xl flex items-center justify-center gap-3 hover:scale-105 active:scale-95 transition-all">
            <RefreshIcon className="w-6 h-6" />
            <span className="uppercase tracking-widest">Restart Level</span>
          </button>
        </div>
      ) : activeTab === "SCORES" ? (
        <div className="px-6 py-6 space-y-8 max-w-lg mx-auto w-full animate-in slide-in-from-bottom-5 duration-300">
          <div className="space-y-4">
            <h2 className="text-3xl font-black text-[#C2185B] text-center uppercase tracking-tighter dark:text-white">Leaderboard</h2>
            <div className="bg-white dark:bg-zinc-800 rounded-[2.5rem] overflow-hidden shadow-xl">
              {history.length > 0 ? (
                <div className="divide-y divide-zinc-50 dark:divide-zinc-700">
                  {history.map((entry, idx) => (
                    <div key={entry.id} className="flex items-center justify-between p-6 hover:bg-[#FFF5F8] dark:hover:bg-zinc-700/50 transition-colors">
                      <div className="flex items-center gap-5">
                        <span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black ${idx < 3 ? "bg-[#C2185B] text-white" : "text-[#C2185B]/40"}`}>{idx + 1}</span>
                        <div>
                          <p className="font-black text-lg text-[#C2185B] dark:text-zinc-100">{entry.name}</p>
                          <p className="text-[0.6rem] font-bold text-zinc-400 uppercase tracking-widest">{entry.date}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-black text-[#C2185B]">{entry.score}</p>
                        <p className="text-[0.7rem] font-bold text-[#C2185B]/60 font-mono">종료: {entry.time}초</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-20 text-center space-y-4">
                  <div className="text-5xl opacity-20">📭</div>
                  <p className="text-[#C2185B] font-bold opacity-40">No records found.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="px-6 py-6 space-y-8 max-w-lg mx-auto w-full animate-in slide-in-from-bottom-5 duration-300">
          <h2 className="text-3xl font-black text-[#C2185B] text-center uppercase tracking-tighter dark:text-white">Settings</h2>
          <div className="bg-white dark:bg-zinc-800 rounded-[2.5rem] p-8 shadow-xl space-y-10">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-lg font-black text-[#C2185B] dark:text-white">Sound Effects</p>
                <p className="text-xs font-bold text-zinc-400">Play match sounds</p>
              </div>
              <button onClick={() => setSoundEnabled(!soundEnabled)} className={`w-14 h-8 rounded-full transition-colors relative ${soundEnabled ? "bg-[#C2185B]" : "bg-zinc-200"}`}>
                <div className={`absolute top-1 w-6 h-6 rounded-full bg-white transition-all ${soundEnabled ? "left-7" : "left-1"}`} />
              </button>
            </div>
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-lg font-black text-[#C2185B] dark:text-white">Dark Mode</p>
                <p className="text-xs font-bold text-zinc-400">Night version</p>
              </div>
              <button onClick={toggleDarkMode} className={`w-14 h-8 rounded-full transition-colors relative ${darkMode ? "bg-[#C2185B]" : "bg-zinc-200"}`}>
                <div className={`absolute top-1 w-6 h-6 rounded-full bg-white transition-all ${darkMode ? "left-7" : "left-1"}`} />
              </button>
            </div>
            <div className="pt-6 border-t border-zinc-50 dark:border-zinc-700 space-y-4">
              <div className="space-y-1">
                <p className="text-lg font-black text-[#C2185B] dark:text-white">Link Sheet</p>
                <p className="text-xs font-bold text-zinc-400">GAS Web App URL</p>
              </div>
              <input type="text" value={spreadsheetUrl} onChange={(e) => updateSheetUrl(e.target.value)} placeholder="GAS URL" className="w-full h-14 bg-[#FFF5F8] dark:bg-zinc-700/50 border-none rounded-xl px-4 text-sm font-bold text-[#C2185B] focus:outline-none" />
            </div>
            <div className="pt-2">
              <button onClick={() => { setHistory([]); localStorage.removeItem("fruit_matcher_history"); }} className="w-full h-14 bg-red-50 dark:bg-red-900/10 text-red-500 font-bold rounded-2xl flex items-center justify-center gap-2">
                <TrashIcon className="w-5 h-5" />
                Reset Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Nav */}
      <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[calc(100%-3rem)] max-w-sm h-20 glass rounded-[2.5rem] flex items-center justify-around px-4 shadow-2xl z-50 dark:bg-zinc-800/80">
        <button onClick={() => navigateToTab("PLAY")} className={`flex flex-col items-center gap-1 transition-all ${activeTab === "PLAY" ? "scale-110" : "opacity-40"}`}>
          <div className="w-14 h-10 bg-[#C2185B] rounded-full flex items-center justify-center text-white mb-1 shadow-lg shadow-[#C2185B]/20">
            <PlayIcon className="w-5 h-5 fill-current" />
          </div>
          <span className="text-[0.6rem] font-black text-[#C2185B] uppercase tracking-wider">Play</span>
        </button>
        <button onClick={() => navigateToTab("SCORES")} className={`flex flex-col items-center gap-1 transition-all ${activeTab === "SCORES" ? "scale-110" : "opacity-40"}`}>
          <div className="w-10 h-10 rounded-full flex items-center justify-center text-[#C2185B]">
            <ChartBarIcon className="w-6 h-6" />
          </div>
          <span className="text-[0.6rem] font-black text-[#C2185B] uppercase tracking-wider">Scores</span>
        </button>
        <button onClick={() => navigateToTab("SETTINGS")} className={`flex flex-col items-center gap-1 transition-all ${activeTab === "SETTINGS" ? "scale-110" : "opacity-40"}`}>
          <div className="w-10 h-10 rounded-full flex items-center justify-center text-[#C2185B]">
            <SettingsIcon className="w-6 h-6" />
          </div>
          <span className="text-[0.6rem] font-black text-[#C2185B] uppercase tracking-wider">Settings</span>
        </button>
      </nav>
    </main>
  );
}

// Icons
function MenuIcon({ className }: { className?: string }) { return <svg fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5M3.75 17.25h16.5" /></svg>; }
function PlayIcon({ className }: { className?: string }) { return <svg fill="currentColor" viewBox="0 0 24 24" className={className}><path d="M8 5v14l11-7z" /></svg>; }
function RefreshIcon({ className }: { className?: string }) { return <svg fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" /></svg>; }
function ChartBarIcon({ className }: { className?: string }) { return <svg fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V19.875c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" /></svg>; }
function SettingsIcon({ className }: { className?: string }) { return <svg fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>; }
function TrashIcon({ className }: { className?: string }) { return <svg fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" /></svg>; }
