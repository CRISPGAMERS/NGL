import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot
} from 'firebase/firestore';
import {
  Lock,
  Send,
  Inbox,
  Settings,
  Download,
  Trash2,
  CheckCircle2,
  Smartphone,
  Globe,
  Battery,
  Clock,
  Repeat,
  ChevronLeft,
  Sparkles,
  Share2,
  Eye,
  ShieldCheck,
  X,
  Copy,
  Check,
  User,
  MapPin
} from 'lucide-react';

// --- Firebase Configuration & Initialization (With Graceful Local Fallback) ---
const rawFirebaseConfig = typeof __firebase_config !== 'undefined'
  ? (typeof __firebase_config === 'string' ? JSON.parse(__firebase_config) : __firebase_config)
  : null;

const isFirebaseConfigured = Boolean(
  rawFirebaseConfig &&
  rawFirebaseConfig.apiKey &&
  rawFirebaseConfig.apiKey !== 'demo-key'
);

let app = null;
let auth = null;
let db = null;

if (isFirebaseConfigured) {
  app = initializeApp(rawFirebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

const appId = typeof __app_id !== 'undefined' ? __app_id : 'ngl-clone-default';
const LOCAL_MSGS_KEY = `ngl_local_messages_${appId}`;
const LOCAL_PROFILE_KEY = `ngl_local_profile_${appId}`;

// --- Constants & Presets ---
const ICEBREAKER_PROMPTS = [
  "be brutally honest about me",
  "what's a memory of us you still think about?",
  "unpopular opinion you have about me?",
  "drop a song rec for me 🎧",
  "confess something you've never told me",
  "first impression of me vs now?",
  "what's my biggest green flag?",
  "if we were stuck on an island, who survives longer?",
  "rate my music taste 1-10",
  "spill some tea ☕"
];

const STORY_THEMES = [
  {
    id: 'classic',
    name: 'NGL Classic',
    gradient: 'linear-gradient(135deg, #EC1187 0%, #FF4757 50%, #FF7A00 100%)',
    c1: '#EC1187',
    c2: '#FF4757',
    c3: '#FF7A00'
  },
  {
    id: 'midnight',
    name: 'Midnight Velvet',
    gradient: 'linear-gradient(135deg, #2E1065 0%, #7E22CE 55%, #EC4899 100%)',
    c1: '#2E1065',
    c2: '#7E22CE',
    c3: '#EC4899'
  },
  {
    id: 'electric',
    name: 'Electric Ocean',
    gradient: 'linear-gradient(135deg, #0F172A 0%, #0284C7 55%, #10B981 100%)',
    c1: '#0F172A',
    c2: '#0284C7',
    c3: '#10B981'
  },
  {
    id: 'sunset',
    name: 'Golden Hour',
    gradient: 'linear-gradient(135deg, #B91C1C 0%, #EA580C 50%, #FACC15 100%)',
    c1: '#B91C1C',
    c2: '#EA580C',
    c3: '#FACC15'
  }
];

// --- Helper: Collect Legitimate Browser & Device Clues ---
async function collectVisitorMetadata() {
  const ua = navigator.userAgent || '';
  const referrer = document.referrer || '';

  // 1. Detect Traffic Source / Instagram In-App Browser
  let trafficSource = 'Direct / Web Browser';
  let isInstagram = false;
  if (/Instagram/i.test(ua) || /instagram\.com/i.test(referrer)) {
    trafficSource = 'Instagram In-App Browser';
    isInstagram = true;
  } else if (/Snapchat/i.test(ua)) {
    trafficSource = 'Snapchat In-App Browser';
  } else if (/WhatsApp/i.test(ua)) {
    trafficSource = 'WhatsApp Link';
  } else if (/FBAN|FBAV/i.test(ua)) {
    trafficSource = 'Facebook In-App Browser';
  } else if (referrer) {
    try {
      trafficSource = `Referral (${new URL(referrer).hostname})`;
    } catch {
      trafficSource = 'External Link';
    }
  }

  // 2. Parse OS & Device Type
  let os = 'Unknown OS';
  let deviceType = 'Desktop';
  if (/iPhone/i.test(ua)) {
    const match = ua.match(/OS (\d+[_\d]*)/);
    os = match ? `iOS ${match[1].replace(/_/g, '.')}` : 'iOS';
    deviceType = 'iPhone';
  } else if (/iPad/i.test(ua)) {
    os = 'iPadOS';
    deviceType = 'iPad';
  } else if (/Android/i.test(ua)) {
    const match = ua.match(/Android (\d+(\.\d+)?)/);
    os = match ? `Android ${match[1]}` : 'Android';
    deviceType = 'Android Phone';
  } else if (/Mac OS X/i.test(ua)) {
    os = 'macOS';
    deviceType = 'Mac';
  } else if (/Windows NT/i.test(ua)) {
    os = 'Windows';
    deviceType = 'Windows PC';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
    deviceType = 'Linux PC';
  }

  // 3. Parse Browser Engine
  let browser = 'Web Browser';
  if (isInstagram) browser = 'Instagram WebView';
  else if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';

  // 4. Screen & Viewport
  const screenRes = `${window.screen?.width || 0}×${window.screen?.height || 0} (${window.devicePixelRatio || 1}x DPR)`;
  const viewport = `${window.innerWidth}×${window.innerHeight}`;

  // 5. Battery Status (where supported by Chromium/Android browsers)
  let batteryInfo = 'Unavailable (Privacy Restricted)';
  try {
    if (navigator.getBattery) {
      const bat = await navigator.getBattery();
      const pct = Math.round(bat.level * 100);
      batteryInfo = `${pct}% (${bat.charging ? 'Charging ⚡' : 'On Battery'})`;
    }
  } catch {
    batteryInfo = 'Unavailable';
  }

  // 6. Timezone & Language
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
  const language = navigator.language || 'Unknown';

  // 7. Repeat-Sender Persistent Session Token
  // Note: Using memory fallback if storage is blocked in strict iframes, while attempting persistent token
  let senderToken = '';
  try {
    const key = `ngl_sender_token_${appId}`;
    senderToken = window.sessionStorage.getItem(key) || '';
    if (!senderToken) {
      senderToken = 'SNDR-' + Math.random().toString(36).substring(2, 6).toUpperCase();
      window.sessionStorage.setItem(key, senderToken);
    }
  } catch {
    senderToken = 'SNDR-' + Math.random().toString(36).substring(2, 6).toUpperCase();
  }

  // 8. Automatic IP-Based City & ISP/Carrier Approximation (Graceful Fallback)
  let ipCity = 'City Approx. Unavailable';
  let ipRegion = '';
  let ipCountry = '';
  let ipIsp = 'Network / ISP Unavailable';
  let ipAddressMasked = 'Hidden';
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
    const res = await fetch('https://ipapi.co/json/', { signal: controller.signal });
    clearTimeout(timeoutId);
    if (res.ok) {
      const geo = await res.json();
      if (geo.city) ipCity = geo.city;
      if (geo.region) ipRegion = geo.region;
      if (geo.country_name) ipCountry = geo.country_name;
      if (geo.org) ipIsp = geo.org;
      if (geo.ip) ipAddressMasked = geo.ip;
    }
  } catch {
    // Graceful fallback if blocked by ad-blocker or offline
  }

  return {
    trafficSource,
    isInstagram,
    referrer: referrer || 'Direct (No Referrer)',
    os,
    deviceType,
    browser,
    screenRes,
    viewport,
    batteryInfo,
    timezone,
    language,
    senderToken,
    ipCity,
    ipRegion,
    ipCountry,
    ipIsp,
    ipAddressMasked,
    userAgentSnippet: ua.slice(0, 140)
  };
}

// --- Helper: Render 9:16 Story Reply Card onto HTML5 Canvas & Download PNG ---
function downloadStoryCardCanvas({ messageText, replyText, handle, theme }) {
  const canvas = document.createElement('canvas');
  const width = 1080;
  const height = 1920;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // 1. Dark sleek canvas backdrop
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient glow behind card
  const glow = ctx.createRadialGradient(width / 2, height * 0.45, 80, width / 2, height * 0.45, 760);
  glow.addColorStop(0, theme.c1 + '55');
  glow.addColorStop(0.5, theme.c3 + '22');
  glow.addColorStop(1, 'rgba(9,9,11,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Helper for rounded rectangles
  const roundRect = (x, y, w, h, radii) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radii);
    ctx.closePath();
  };

  // Word-wrap text helper
  const wrapText = (text, maxWidth, font) => {
    ctx.font = font;
    const words = text.split(/\s+/);
    const lines = [];
    let currentLine = '';

    for (let i = 0; i < words.length; i++) {
      const testLine = currentLine ? `${currentLine} ${words[i]}` : words[i];
      const metrics = ctx.measureText(testLine);
      if (metrics.width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = words[i];
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines.length ? lines : [' '];
  };

  const cardWidth = 900;
  const cardX = (width - cardWidth) / 2;

  const qFont = '800 44px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const aFont = '700 48px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  const qLines = wrapText(messageText, cardWidth - 110, qFont);
  const finalReply = replyText.trim() || '👀✨';
  const aLines = wrapText(finalReply, cardWidth - 110, aFont);

  const headerHeight = Math.max(240, 120 + qLines.length * 60);
  const bodyHeight = Math.max(260, 140 + aLines.length * 68);
  const totalCardHeight = headerHeight + bodyHeight;
  const startY = Math.max(260, (height - totalCardHeight) / 2 - 40);

  // 2. Card Shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  roundRect(cardX, startY, cardWidth, totalCardHeight, 56);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // 3. Top NGL Gradient Header (Question)
  const headerGrad = ctx.createLinearGradient(cardX, startY, cardX + cardWidth, startY + headerHeight);
  headerGrad.addColorStop(0, theme.c1);
  headerGrad.addColorStop(0.5, theme.c2);
  headerGrad.addColorStop(1, theme.c3);

  roundRect(cardX, startY, cardWidth, headerHeight, [56, 56, 0, 0]);
  ctx.fillStyle = headerGrad;
  ctx.fill();

  // Small pill tag at top of question header
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.textAlign = 'center';
  ctx.fillText('send me anonymous messages!', width / 2, startY + 58);

  // Question Text
  ctx.font = qFont;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  const qStartY = startY + 115 + (headerHeight - 120 - qLines.length * 60) / 2;
  qLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, qStartY + idx * 60);
  });

  // 4. Bottom White Answer Box
  roundRect(cardX, startY + headerHeight, cardWidth, bodyHeight, [0, 0, 56, 56]);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.font = aFont;
  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  const aStartY = startY + headerHeight + 85 + (bodyHeight - 130 - aLines.length * 68) / 2;
  aLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, aStartY + idx * 68);
  });

  // 5. Footer Watermark Badge
  ctx.font = '800 32px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(`ngl.link/${handle.replace(/^@/, '')}`, width / 2, startY + totalCardHeight + 85);

  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillText('🔒 anonymous q&a', width / 2, startY + totalCardHeight + 132);

  // Trigger PNG Download
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = `ngl-story-reply-${Date.now()}.png`;
  link.href = dataUrl;
  link.click();
}

// --- Error Boundary Component ---
class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected UI error' };
  }

  componentDidCatch(error, errorInfo) {
    console.error('App ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-6 text-center space-y-4">
            <h2 className="text-lg font-black text-rose-400">Something went wrong</h2>
            <p className="text-xs text-zinc-400 break-words">{this.state.errorMessage}</p>
            <button
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="px-5 py-2.5 rounded-full bg-gradient-to-r from-pink-600 to-orange-500 text-white text-xs font-extrabold"
            >
              Reload View
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function NGLMainApp() {
  // --- Route Detection Helper (`#/inbox`, `#/database`, or `?inbox=1`) ---
  const getInitialRoute = () => {
    try {
      const hash = (window.location.hash || '').toLowerCase();
      const search = (window.location.search || '').toLowerCase();
      if (
        hash.includes('inbox') ||
        hash.includes('database') ||
        search.includes('inbox=1') ||
        search.includes('database=1')
      ) {
        return 'inbox';
      }
    } catch {
      // ignore
    }
    return 'public';
  };

  // --- Auth & App Mode State ---
  const [user, setUser] = useState(null);
  const [viewMode, setViewMode] = useState(getInitialRoute); // 'public' | 'inbox'
  const [toastMsg, setToastMsg] = useState('');
  const [copiedType, setCopiedType] = useState(''); // '' | 'public' | 'inbox'
  const [copiedLink, setCopiedLink] = useState(false);
  const [showCreateOwnModal, setShowCreateOwnModal] = useState(false);

  // --- Profile & Message State ---
  const [profile, setProfile] = useState({
    handle: '@its_triaksha_',
    prompt: 'send me anonymous messages!',
    avatarUrl: '',
    ownerPin: '1234'
  });
  const [settingsForm, setSettingsForm] = useState({
    handle: '@its_triaksha_',
    prompt: 'send me anonymous messages!',
    avatarUrl: '',
    ownerPin: '1234'
  });
  const [messages, setMessages] = useState([]);
  const [tapCount, setTapCount] = useState(247);

  // --- Public Form State ---
  const [messageInput, setMessageInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isSentSuccess, setIsSentSuccess] = useState(false);
  const [diceSpin, setDiceSpin] = useState(false);

  // --- Owner Inbox & Story Card State ---
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState(false);
  const [ownerPinInput, setOwnerPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'unread'
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [selectedTheme, setSelectedTheme] = useState(STORY_THEMES[0]);
  const [showSettings, setShowSettings] = useState(false);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2600);
  };

  // Sync URL hash/query changes so both links work seamlessly
  useEffect(() => {
    const handleLocationChange = () => {
      setViewMode(getInitialRoute());
    };
    window.addEventListener('hashchange', handleLocationChange);
    window.addEventListener('popstate', handleLocationChange);
    return () => {
      window.removeEventListener('hashchange', handleLocationChange);
      window.removeEventListener('popstate', handleLocationChange);
    };
  }, []);

  const navigateToRoute = (targetMode) => {
    setViewMode(targetMode);
    try {
      if (targetMode === 'inbox') {
        window.location.hash = '#/inbox';
      } else {
        window.location.hash = '#/';
      }
    } catch {
      // ignore in restricted iframes
    }
  };

  const getPublicShareUrl = () => {
    const base = window.location.href.split('#')[0].split('?')[0];
    return `${base}#/`;
  };

  const getOwnerDatabaseUrl = () => {
    const base = window.location.href.split('#')[0].split('?')[0];
    return `${base}#/inbox`;
  };

  const handleCopySpecificLink = (type) => {
    const targetUrl = type === 'inbox' ? getOwnerDatabaseUrl() : getPublicShareUrl();
    navigator.clipboard?.writeText(targetUrl);
    setCopiedType(type);
    showToast(
      type === 'inbox'
        ? 'Owner Database link (#/inbox) copied!'
        : 'Public Q&A link (#/) copied!'
    );
    setTimeout(() => setCopiedType(''), 2500);
  };

  // --- 1. Firebase Auth Initialization (With Local Fallback) ---
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setUser({ uid: 'local-preview-user', isLocal: true });
      return;
    }

    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('Firebase auth error:', err);
        setUser({ uid: 'local-preview-user', isLocal: true });
      }
    };

    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // --- 2. Data Listeners (Firestore when configured, LocalStorage fallback in sandbox) ---
  useEffect(() => {
    if (!user) return;

    if (!isFirebaseConfigured || user.isLocal || !db) {
      try {
        const savedProfile = window.localStorage.getItem(LOCAL_PROFILE_KEY);
        if (savedProfile) {
          const parsedProfile = JSON.parse(savedProfile);
          setProfile((prev) => ({ ...prev, ...parsedProfile }));
          setSettingsForm((prev) => ({ ...prev, ...parsedProfile }));
        }
        const savedMsgs = window.localStorage.getItem(LOCAL_MSGS_KEY);
        if (savedMsgs) {
          const parsedMsgs = JSON.parse(savedMsgs);
          parsedMsgs.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
          setMessages(parsedMsgs);
          setTapCount(247 + parsedMsgs.length);
        }
      } catch (err) {
        console.warn('Local storage read warning:', err);
      }
      return;
    }

    // Listen to Profile Settings
    const profileRef = doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'profile');
    const unsubProfile = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setProfile((prev) => ({ ...prev, ...data }));
          setSettingsForm((prev) => ({ ...prev, ...data }));
        }
      },
      (err) => console.error('Profile listener error:', err)
    );

    // Listen to Incoming Messages
    const msgsRef = collection(db, 'artifacts', appId, 'public', 'data', 'ngl_messages');
    const unsubMsgs = onSnapshot(
      msgsRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data()
        }));
        list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setMessages(list);
        setTapCount(247 + list.length);
      },
      (err) => console.error('Messages listener error:', err)
    );

    return () => {
      unsubProfile();
      unsubMsgs();
    };
  }, [user]);

  const persistLocalMessages = (nextMessages) => {
    const sorted = [...nextMessages].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    setMessages(sorted);
    setTapCount(247 + sorted.length);
    try {
      window.localStorage.setItem(LOCAL_MSGS_KEY, JSON.stringify(sorted));
    } catch (err) {
      console.warn('Local storage write warning:', err);
    }
  };

  // --- Compute Repeat Sender Counts ---
  const senderFrequencyMap = messages.reduce((acc, msg) => {
    const token = msg.metadata?.senderToken || 'UNKNOWN';
    acc[token] = (acc[token] || 0) + 1;
    return acc;
  }, {});

  // --- Handlers: Public View ---
  const handleDicePrompt = () => {
    setDiceSpin(true);
    setTimeout(() => setDiceSpin(false), 350);
    const others = ICEBREAKER_PROMPTS.filter((p) => p !== messageInput);
    const randomPrompt = others[Math.floor(Math.random() * others.length)];
    setMessageInput(randomPrompt);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const trimmed = messageInput.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);
    try {
      const metadata = await collectVisitorMetadata();
      const newPayload = {
        text: trimmed,
        createdAtMs: Date.now(),
        createdAtISO: new Date().toISOString(),
        isRead: false,
        ownerReply: '',
        metadata
      };

      if (!isFirebaseConfigured || user?.isLocal || !db) {
        const localDoc = {
          id: 'msg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          ...newPayload
        };
        persistLocalMessages([localDoc, ...messages]);
      } else {
        const msgsRef = collection(db, 'artifacts', appId, 'public', 'data', 'ngl_messages');
        await addDoc(msgsRef, newPayload);
      }

      setMessageInput('');
      setIsSentSuccess(true);
    } catch (err) {
      console.error('Failed to send message:', err);
      showToast('Could not send message. Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  const handleCopyShareLink = () => {
    const url = window.location.href;
    navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    showToast('Link copied! Paste it into your Instagram Story.');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  // --- Handlers: Owner Inbox & Story Reply ---
  const handleOpenMessage = async (msg) => {
    setSelectedMessage(msg);
    setReplyDraft(msg.ownerReply || '');
    if (!msg.isRead) {
      if (!isFirebaseConfigured || user?.isLocal || !db) {
        const updated = messages.map((m) => (m.id === msg.id ? { ...m, isRead: true } : m));
        persistLocalMessages(updated);
      } else {
        try {
          const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'ngl_messages', msg.id);
          await updateDoc(docRef, { isRead: true });
        } catch (err) {
          console.error('Mark read error:', err);
        }
      }
    }
  };

  const handleSaveReply = async () => {
    if (!selectedMessage) return;
    try {
      if (!isFirebaseConfigured || user?.isLocal || !db) {
        const updated = messages.map((m) =>
          m.id === selectedMessage.id ? { ...m, ownerReply: replyDraft } : m
        );
        persistLocalMessages(updated);
      } else {
        const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'ngl_messages', selectedMessage.id);
        await updateDoc(docRef, { ownerReply: replyDraft });
      }
      setSelectedMessage((prev) => ({ ...prev, ownerReply: replyDraft }));
      showToast('Reply saved!');
    } catch (err) {
      console.error('Save reply error:', err);
    }
  };

  const handleDeleteMessage = async (msgId) => {
    try {
      if (!isFirebaseConfigured || user?.isLocal || !db) {
        const updated = messages.filter((m) => m.id !== msgId);
        persistLocalMessages(updated);
      } else {
        const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'ngl_messages', msgId);
        await deleteDoc(docRef);
      }
      if (selectedMessage?.id === msgId) setSelectedMessage(null);
      showToast('Message deleted');
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const cleaned = {
        handle: settingsForm.handle.trim() || '@its_triaksha_',
        prompt: settingsForm.prompt.trim() || 'send me anonymous messages!',
        avatarUrl: settingsForm.avatarUrl.trim(),
        ownerPin: settingsForm.ownerPin.trim() || '1234'
      };

      if (!isFirebaseConfigured || user?.isLocal || !db) {
        try {
          window.localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(cleaned));
        } catch (err) {
          console.warn('Local profile save warning:', err);
        }
      } else {
        const profileRef = doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'profile');
        await setDoc(profileRef, cleaned, { merge: true });
      }

      setProfile(cleaned);
      setShowSettings(false);
      showToast('Profile settings updated!');
    } catch (err) {
      console.error('Settings save error:', err);
      showToast('Error saving settings.');
    }
  };

  const handleUnlockOwner = (e) => {
    e.preventDefault();
    if (ownerPinInput === profile.ownerPin) {
      setIsOwnerUnlocked(true);
      setPinError('');
      setOwnerPinInput('');
    } else {
      setPinError('Incorrect PIN (Default is 1234)');
    }
  };

  const unreadCount = messages.filter((m) => !m.isRead).length;
  const filteredMessages = filterTab === 'unread' ? messages.filter((m) => !m.isRead) : messages;

  return (
    <div
      className="min-h-screen w-full font-sans antialiased selection:bg-pink-500 selection:text-white flex flex-col"
      style={{
        background:
          viewMode === 'public'
            ? 'linear-gradient(145deg, #EC1187 0%, #FF2A6D 48%, #FF7A00 100%)'
            : '#09090B'
      }}
    >
      {/* Floating Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-zinc-900 text-white px-5 py-3 rounded-full shadow-2xl border border-white/15 text-sm font-semibold flex items-center gap-2 animate-bounce">
          <Sparkles className="w-4 h-4 text-pink-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Minimal Top Bar: Only shown in Owner Inbox mode (Public page stays 100% clean) */}
      {viewMode === 'inbox' && (
        <header className="w-full px-4 pt-3 pb-2 flex flex-wrap items-center justify-between gap-2 max-w-4xl mx-auto z-20">
          <button
            onClick={() => navigateToRoute('public')}
            className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800 flex items-center gap-1.5 transition-all"
          >
            <Eye className="w-3.5 h-3.5 text-pink-400" />
            <span>Open Public Q&A Page</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleCopySpecificLink('public')}
              className="bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-800 px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95"
            >
              {copiedType === 'public' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Share2 className="w-3.5 h-3.5 text-pink-400" />
              )}
              <span>{copiedType === 'public' ? 'Copied Public Link!' : 'Copy Public Q&A Link'}</span>
            </button>

            <button
              onClick={() => handleCopySpecificLink('inbox')}
              className="bg-gradient-to-r from-pink-600 to-orange-500 hover:opacity-95 text-white px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-md transition-all active:scale-95"
            >
              {copiedType === 'inbox' ? (
                <Check className="w-3.5 h-3.5 text-white" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedType === 'inbox' ? 'Copied Database Link!' : 'Copy Database Link'}</span>
            </button>
          </div>
        </header>
      )}

      {/* ===================================================================== */}
      {/* VIEW 1: PUBLIC NGL CLONE VIEW                                         */}
      {/* ===================================================================== */}
      {viewMode === 'public' && (
        <main className="flex-1 flex flex-col items-center justify-center px-4 py-8 max-w-md w-full mx-auto">
          {!isSentSuccess ? (
            <div className="w-full space-y-5">
              {/* Main NGL Card */}
              <div className="rounded-[28px] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.28)] bg-white/95 backdrop-blur-xl border border-white/40">
                {/* Top White Header Strip */}
                <div className="bg-white px-5 py-4 flex items-center gap-3.5">
                  {profile.avatarUrl ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.handle}
                      className="w-12 h-12 rounded-full object-cover ring-2 ring-pink-500/30 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-zinc-200 border border-zinc-300/80 flex items-center justify-center text-zinc-500 shrink-0 overflow-hidden">
                      <User className="w-7 h-7 stroke-[2]" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-zinc-500 truncate">{profile.handle}</p>
                    <h1 className="text-[17px] font-extrabold text-zinc-950 leading-snug">
                      {profile.prompt}
                    </h1>
                  </div>
                </div>

                {/* Translucent Pink-Tinted Input Body */}
                <form onSubmit={handleSendMessage} className="relative bg-gradient-to-b from-pink-100/80 to-orange-100/75 p-4">
                  <textarea
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value.slice(0, 300))}
                    placeholder="send me anonymous messages..."
                    rows={4}
                    className="w-full bg-transparent text-zinc-900 placeholder-zinc-500/80 font-bold text-lg resize-none focus:outline-none pr-12 leading-relaxed"
                  />

                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[11px] font-bold text-zinc-500">
                      {messageInput.length}/300
                    </span>

                    {/* Floating Dice Icebreaker Button */}
                    <button
                      type="button"
                      onClick={handleDicePrompt}
                      title="Random question idea"
                      className={`w-10 h-10 rounded-full bg-white/90 hover:bg-white shadow-md flex items-center justify-center text-lg transition-transform active:scale-90 ${
                        diceSpin ? 'rotate-180' : ''
                      }`}
                    >
                      🎲
                    </button>
                  </div>
                </form>
              </div>

              {/* Anonymous Guarantee Badge */}
              <div className="flex items-center justify-center gap-1.5 text-white/95 text-xs font-extrabold tracking-wide drop-shadow-sm">
                <Lock className="w-3.5 h-3.5 animate-pulse" />
                <span>anonymous q&a</span>
              </div>

              {/* High-Contrast Black Pill Send Button */}
              {messageInput.trim().length > 0 && (
                <button
                  onClick={handleSendMessage}
                  disabled={isSending}
                  className="w-full py-4 rounded-full bg-zinc-950 hover:bg-zinc-900 text-white font-black text-lg shadow-[0_14px_30px_rgba(0,0,0,0.35)] transition-all active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {isSending ? (
                    <span>Sending...</span>
                  ) : (
                    <>
                      <span>Send!</span>
                    </>
                  )}
                </button>
              )}

              {/* Social Proof Counter */}
              <div className="pt-4 text-center space-y-3">
                <p className="text-white font-extrabold text-sm drop-shadow-sm">
                  👇 {tapCount} friends just tapped the button 👇
                </p>

                <button
                  type="button"
                  onClick={() => setShowCreateOwnModal(true)}
                  className="w-full py-3.5 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/30 text-white font-extrabold text-sm transition-all active:scale-[0.98]"
                >
                  Get your own messages!
                </button>
              </div>
            </div>
          ) : (
            /* Sent Confirmation Screen */
            <div className="w-full text-center space-y-6 py-8 animate-fade-in">
              <div className="w-24 h-24 rounded-full bg-white text-pink-600 mx-auto flex items-center justify-center shadow-2xl">
                <CheckCircle2 className="w-14 h-14 stroke-[2.5]" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-3xl font-black text-white tracking-tight">Sent!</h2>
                <p className="text-white/90 font-semibold text-sm">
                  Your message was delivered to {profile.handle}
                </p>
              </div>

              <div className="pt-4 space-y-3">
                <button
                  type="button"
                  onClick={() => setShowCreateOwnModal(true)}
                  className="w-full py-4 rounded-full bg-zinc-950 hover:bg-zinc-900 text-white font-black text-base shadow-xl transition-all active:scale-[0.98]"
                >
                  Get your own messages!
                </button>

                <button
                  onClick={() => setIsSentSuccess(false)}
                  className="block w-full py-2 text-white font-extrabold text-sm underline underline-offset-4 hover:text-white/80"
                >
                  Send another message
                </button>
              </div>
            </div>
          )}
        </main>
      )}

      {/* Friendly Info Modal when visitors tap "Get your own messages!" */}
      {showCreateOwnModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white text-zinc-950 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl text-center">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-pink-500 to-orange-500 text-white mx-auto flex items-center justify-center shadow-md">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-black">Create Your Own Q&A Link</h3>
            <p className="text-xs text-zinc-600 leading-relaxed font-medium">
              This page is a custom anonymous Q&A link created for{' '}
              <span className="font-extrabold text-zinc-900">{profile.handle}</span>. Want your own? Deploy this app on Vercel or Netlify and share your link on your Instagram Story!
            </p>
            <button
              type="button"
              onClick={() => setShowCreateOwnModal(false)}
              className="w-full py-3 rounded-full bg-zinc-950 hover:bg-zinc-900 text-white font-extrabold text-sm transition-all"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: PRIVATE OWNER INBOX & CLUES DASHBOARD                         */}
      {/* ===================================================================== */}
      {viewMode === 'inbox' && (
        <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 text-white space-y-6">
          {!isOwnerUnlocked ? (
            <div className="max-w-sm mx-auto mt-8 bg-zinc-900 border border-zinc-800 rounded-3xl p-6 space-y-5 shadow-2xl">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-pink-500 to-orange-500 flex items-center justify-center mx-auto shadow-lg">
                <Lock className="w-6 h-6 text-white" />
              </div>
              <div className="text-center space-y-1">
                <h2 className="text-xl font-black">Owner Database & Inbox</h2>
                <p className="text-xs text-zinc-400">
                  Enter your PIN to read messages & inspect sender clues
                </p>
              </div>
              <form onSubmit={handleUnlockOwner} className="space-y-3">
                <input
                  type="password"
                  inputMode="numeric"
                  placeholder="Enter PIN (default: 1234)"
                  value={ownerPinInput}
                  onChange={(e) => setOwnerPinInput(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 focus:border-pink-500 rounded-2xl px-4 py-3 text-center text-base font-bold tracking-widest text-white focus:outline-none"
                />
                {pinError && (
                  <p className="text-xs text-rose-400 text-center font-semibold">{pinError}</p>
                )}
                <button
                  type="submit"
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-pink-600 to-orange-500 font-extrabold text-sm hover:opacity-95 transition-all shadow-lg"
                >
                  Unlock Inbox
                </button>
              </form>
            </div>
          ) : (
            <>
              {/* Inbox Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 bg-zinc-900/90 border border-zinc-800 p-4 rounded-3xl">
                <div className="flex items-center gap-3">
                  {profile.avatarUrl ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.handle}
                      className="w-11 h-11 rounded-full object-cover ring-2 ring-pink-500/40"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-400 shrink-0">
                      <User className="w-6 h-6 stroke-[2]" />
                    </div>
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-black text-base">{profile.handle}</h2>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-pink-500/15 text-pink-400 border border-pink-500/30">
                        {unreadCount} unread
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 truncate max-w-xs">{profile.prompt}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyShareLink}
                    className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5 text-pink-400" />
                    <span>{copiedLink ? 'Copied!' : 'Copy Current URL'}</span>
                  </button>
                  <button
                    onClick={() => {
                      setSettingsForm(profile);
                      setShowSettings(true);
                    }}
                    className="p-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors"
                    title="Customize Profile & PIN"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setIsOwnerUnlocked(false)}
                    className="px-3 py-2 rounded-xl bg-zinc-800/70 hover:bg-zinc-800 text-xs font-bold text-zinc-400 hover:text-white transition-colors"
                  >
                    Lock
                  </button>
                </div>
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setFilterTab('all')}
                  className={`px-4 py-1.5 rounded-full text-xs font-extrabold transition-all ${
                    filterTab === 'all'
                      ? 'bg-white text-zinc-950'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                  }`}
                >
                  All Messages ({messages.length})
                </button>
                <button
                  onClick={() => setFilterTab('unread')}
                  className={`px-4 py-1.5 rounded-full text-xs font-extrabold transition-all ${
                    filterTab === 'unread'
                      ? 'bg-white text-zinc-950'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                  }`}
                >
                  Unread ({unreadCount})
                </button>
              </div>

              {/* Messages List & Story Reply Studio */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Column: Messages & Sender Clues */}
                <div className="lg:col-span-7 space-y-3">
                  {filteredMessages.length === 0 ? (
                    <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-3xl p-10 text-center space-y-2">
                      <Inbox className="w-8 h-8 text-zinc-600 mx-auto" />
                      <p className="text-sm font-bold text-zinc-400">No messages yet</p>
                      <p className="text-xs text-zinc-500">
                        Share your Public Q&A Link on your Instagram Story to start receiving messages.
                      </p>
                    </div>
                  ) : (
                    filteredMessages.map((msg) => {
                      const meta = msg.metadata || {};
                      const repeatCount = senderFrequencyMap[meta.senderToken] || 1;
                      const isSelected = selectedMessage?.id === msg.id;

                      return (
                        <div
                          key={msg.id}
                          onClick={() => handleOpenMessage(msg)}
                          className={`cursor-pointer rounded-3xl p-4 border transition-all space-y-3 ${
                            isSelected
                              ? 'bg-zinc-900 border-pink-500 shadow-lg shadow-pink-500/10'
                              : 'bg-zinc-900/75 border-zinc-800 hover:border-zinc-700'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                {!msg.isRead && (
                                  <span className="w-2 h-2 rounded-full bg-pink-500 inline-block" />
                                )}
                                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300">
                                  {meta.senderToken || 'SNDR-????'}
                                </span>
                                {repeatCount > 1 && (
                                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                    <Repeat className="w-3 h-3" />
                                    {repeatCount} msgs same session
                                  </span>
                                )}
                                {meta.isInstagram && (
                                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-gradient-to-r from-pink-500/20 to-orange-500/20 text-pink-300 border border-pink-500/30">
                                    IG Story / WebView
                                  </span>
                                )}
                              </div>
                              <p className="text-base font-bold text-white leading-snug pt-1">
                                "{msg.text}"
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteMessage(msg.id);
                              }}
                              className="p-2 rounded-xl text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                              title="Delete message"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Captured Browser & Network Clues Grid */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-zinc-800/80 text-[11px] text-zinc-400">
                            <div className="flex items-center gap-1.5 truncate">
                              <Smartphone className="w-3.5 h-3.5 text-pink-400 shrink-0" />
                              <span className="truncate">
                                {meta.deviceType || 'Device'} • {meta.os || 'OS'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 truncate">
                              <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                              <span className="truncate">{meta.trafficSource || 'Direct'}</span>
                            </div>
                            <div className="flex items-center gap-1.5 truncate">
                              <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                              <span className="truncate">
                                {meta.ipCity || 'City N/A'} {meta.ipRegion ? `(${meta.ipRegion})` : ''}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 truncate">
                              <Battery className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span className="truncate">{meta.batteryInfo || 'N/A'}</span>
                            </div>
                            <div className="flex items-center gap-1.5 truncate">
                              <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span className="truncate">{meta.timezone || 'UTC'}</span>
                            </div>
                            <div className="flex items-center gap-1.5 truncate">
                              <ShieldCheck className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                              <span className="truncate">{meta.ipIsp || meta.screenRes || 'N/A'}</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[10px] text-zinc-500">
                            <span>
                              {msg.createdAtISO
                                ? new Date(msg.createdAtISO).toLocaleString()
                                : 'Just now'}
                            </span>
                            <span className="text-pink-400 font-bold">
                              {msg.ownerReply ? 'Replied ✓ • Click to edit' : 'Click to make Story card →'}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Right Column: 9:16 Story Reply Card Studio */}
                <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-3xl p-5 space-y-4 lg:sticky lg:top-6">
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-sm flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-pink-400" />
                      <span>9:16 Story Reply Studio</span>
                    </h3>
                    {selectedMessage && (
                      <button
                        type="button"
                        onClick={() => setSelectedMessage(null)}
                        className="text-xs text-zinc-400 hover:text-white flex items-center gap-1 lg:hidden"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Back</span>
                      </button>
                    )}
                  </div>

                  {!selectedMessage ? (
                    <div className="py-12 text-center text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-2xl px-4">
                      Select any message on the left to write your reply and export a 1080×1920 Instagram Story PNG.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Theme Selector */}
                      <div className="flex items-center gap-2 flex-wrap">
                        {STORY_THEMES.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTheme(t)}
                            className={`px-3 py-1 rounded-full text-[11px] font-extrabold border transition-all ${
                              selectedTheme.id === t.id
                                ? 'border-white text-white scale-105'
                                : 'border-zinc-700 text-zinc-400 hover:text-white'
                            }`}
                            style={{ background: t.gradient }}
                          >
                            {t.name}
                          </button>
                        ))}
                      </div>

                      {/* Live Card Preview */}
                      <div className="rounded-2xl overflow-hidden shadow-xl border border-white/10">
                        <div
                          className="p-5 text-center space-y-1.5"
                          style={{ background: selectedTheme.gradient }}
                        >
                          <p className="text-[10px] font-bold uppercase tracking-wider text-white/85">
                            send me anonymous messages!
                          </p>
                          <p className="text-sm font-black text-white leading-snug">
                            {selectedMessage.text}
                          </p>
                        </div>
                        <div className="bg-white p-5 text-center">
                          <p className="text-sm font-extrabold text-zinc-900">
                            {replyDraft.trim() || 'Your reply will appear here...'}
                          </p>
                        </div>
                      </div>

                      {/* Reply Input */}
                      <div className="space-y-2">
                        <textarea
                          value={replyDraft}
                          onChange={(e) => setReplyDraft(e.target.value.slice(0, 220))}
                          placeholder="Type your reply for your Instagram Story..."
                          rows={3}
                          className="w-full bg-zinc-950 border border-zinc-800 focus:border-pink-500 rounded-2xl p-3 text-sm font-semibold text-white focus:outline-none resize-none"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleSaveReply}
                            className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-extrabold text-white transition-colors"
                          >
                            Save Reply
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadStoryCardCanvas({
                                messageText: selectedMessage.text,
                                replyText: replyDraft,
                                handle: profile.handle,
                                theme: selectedTheme
                              })
                            }
                            className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-pink-600 to-orange-500 hover:opacity-95 text-xs font-black text-white flex items-center justify-center gap-1.5 shadow-lg transition-all"
                          >
                            <Download className="w-4 h-4" />
                            <span>Download 9:16 Story PNG</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </main>
      )}

      {/* ===================================================================== */}
      {/* SETTINGS MODAL (CUSTOMIZE HANDLE, PROMPT, AVATAR & PIN)               */}
      {/* ===================================================================== */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 space-y-5 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">Customize Link & Inbox</h3>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="p-1.5 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-400 mb-1">
                  Instagram Handle
                </label>
                <input
                  type="text"
                  value={settingsForm.handle}
                  onChange={(e) => setSettingsForm({ ...settingsForm, handle: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-white focus:border-pink-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 mb-1">
                  Story Prompt Question
                </label>
                <input
                  type="text"
                  value={settingsForm.prompt}
                  onChange={(e) => setSettingsForm({ ...settingsForm, prompt: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-white focus:border-pink-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 mb-1">
                  Owner Inbox PIN
                </label>
                <input
                  type="text"
                  value={settingsForm.ownerPin}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, ownerPin: e.target.value })
                  }
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-white focus:border-pink-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 mb-1">
                  Profile Photo URL (Optional — leave blank for default icon)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={settingsForm.avatarUrl}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, avatarUrl: e.target.value })
                  }
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-white focus:border-pink-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-pink-600 to-orange-500 text-white font-black text-sm shadow-lg hover:opacity-95 transition-all"
              >
                Save Changes
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <NGLMainApp />
    </AppErrorBoundary>
  );
}