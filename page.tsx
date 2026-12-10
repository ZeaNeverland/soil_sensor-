'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

const DEVICE_ID = process.env.NEXT_PUBLIC_DEVICE_ID || 'esp32-demo-12345';
const POLL_MS = 4000;
const ONLINE_WINDOW_MS = 20000;

type Reading = { value: number; created_at: string };
type Activity = { id: number; title: string; detail: string; time: string };
type ActiveUser = { user_id: string; email: string; last_seen: string };
type ReadingsResult =
  | { ok: true; readings: Reading[] }
  | { ok: false; message: string };

function isReading(value: unknown): value is Reading {
  return typeof value === 'object' &&
    value !== null &&
    'value' in value &&
    typeof value.value === 'number' &&
    'created_at' in value &&
    typeof value.created_at === 'string';
}

async function fetchDashboardReadings(): Promise<ReadingsResult> {
  if (!supabase) {
    return {
      ok: false,
      message: 'Konfigurasi Supabase belum lengkap. Atur URL dan anon key di environment dashboard.',
    };
  }

  try {
    const { data, error: queryError } = await supabase
      .from('readings')
      .select('value, created_at')
      .eq('device_id', DEVICE_ID)
      .order('created_at', { ascending: true })
      .limit(40);

    if (queryError) {
      return {
        ok: false,
        message: queryError.code === '42501'
          ? 'Akses database ditolak oleh RLS. Terapkan policy authenticated di supabase/schema.sql.'
          : `Gagal membaca data Supabase: ${queryError.message}`,
      };
    }

    if (!data.every(isReading)) {
      return {
        ok: false,
        message: 'Respons Supabase tidak sesuai format pembacaan sensor.',
      };
    }

    return { ok: true, readings: data };
  } catch {
    return {
      ok: false,
      message: 'Tidak dapat menghubungi Supabase Data API. Periksa koneksi dan URL project.',
    };
  }
}

const DEMO_VALUES = [38, 41, 44, 42, 39, 36, 33, 31, 28, 26, 24, 27];

function createDemoReadings(): Reading[] {
  const now = Date.now();
  return DEMO_VALUES.map((value, index) => ({
    value,
    created_at: new Date(now - (DEMO_VALUES.length - index) * POLL_MS).toISOString(),
  }));
}

function levelOf(value: number | null) {
  if (value === null) {
    return { label: 'Menunggu data', color: '#94a3b8', text: 'Belum ada pembacaan dari sensor.' };
  }
  if (value < 30) {
    return { label: 'Kering', color: '#f59e0b', text: 'Tanah mulai kering, segera siram manual.' };
  }
  if (value <= 70) {
    return { label: 'Ideal', color: '#10b981', text: 'Kelembapan ideal. Tidak perlu disiram sekarang.' };
  }
  return { label: 'Basah', color: '#3b82f6', text: 'Tanah cukup basah. Tahan penyiraman sementara.' };
}

function LeafIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20.8 3.2C13.5 3 7.2 5.7 5.1 10.4c-1.7 3.8.1 7.5 3.3 8.8 3.8 1.6 8.1-.6 9.8-5.1 1.4-3.7 1.8-7.5 2.6-10.9Z" fill="currentColor" opacity=".95" />
      <path d="M4.1 21c2.7-5.7 6.7-9.6 12.6-12.7" stroke="#d1fae5" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function Gauge({ value }: { value: number | null }) {
  const size = 240;
  const radius = 86;
  const circumference = 2 * Math.PI * radius;
  const percentage = value === null ? 0 : Math.min(100, Math.max(0, value));
  const level = levelOf(value);

  return (
    <div className="gauge" style={{ '--gauge-color': level.color } as React.CSSProperties}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-label={`Kelembapan ${percentage}%`}>
        <circle cx={size / 2} cy={size / 2} r={radius} className="gauge-track" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          className="gauge-progress"
          strokeDasharray={`${(percentage / 100) * circumference} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="gauge-center">
        <div className="gauge-leaf"><LeafIcon size={28} /></div>
        <strong>{value === null ? '--' : Math.round(value)}<span>%</span></strong>
        <b style={{ color: level.color }}>{level.label}</b>
      </div>
    </div>
  );
}

function AreaChart({ data }: { data: Reading[] }) {
  const width = 640;
  const height = 210;
  const padding = 18;
  const chartHeight = height - padding * 2;

  const points = data.map((reading, index) => {
    const x = data.length === 1 ? width / 2 : (index / (data.length - 1)) * width;
    const y = padding + (1 - reading.value / 100) * chartHeight;
    return [x, y] as const;
  });

  const line = points.map(([x, y], index) =>
    `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
  ).join(' ');
  const area = points.length
    ? `${line} L${points[points.length - 1][0]},${height - padding} L${points[0][0]},${height - padding} Z`
    : '';

  return (
    <svg className="area-chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Grafik riwayat kelembapan">
      {[20, 60, 100, 140, 180].map((y) => (
        <line key={y} x1="0" y1={y} x2={width} y2={y} className="chart-grid" />
      ))}
      {area && (
        <>
          <defs>
            <linearGradient id="soilArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity=".38" />
              <stop offset="100%" stopColor="#10b981" stopOpacity=".02" />
            </linearGradient>
          </defs>
          <path d={area} fill="url(#soilArea)" />
          <path d={line} fill="none" stroke="#34d399" strokeWidth="3" vectorEffect="non-scaling-stroke" />
          {points.map(([x, y], index) => (
            <circle key={index} cx={x} cy={y} r="3" fill="#10b981" />
          ))}
        </>
      )}
    </svg>
  );
}

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [readings, setReadings] = useState<Reading[]>([]);
  const [demoReadings, setDemoReadings] = useState<Reading[]>([]);
  const [activeUsers, setActiveUsers] = useState<ActiveUser[]>([]);
  const [presenceError, setPresenceError] = useState('');
  const [simulation, setSimulation] = useState(false);
  const [notifications, setNotifications] = useState(true);
  const [threshold, setThreshold] = useState(30);
  const [profile, setProfile] = useState('Monstera');
  const [manualLogs, setManualLogs] = useState<Activity[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};
    const timer = window.setTimeout(() => {
      try {
        setNotifications(localStorage.getItem('soilNotifications') !== 'false');
        setProfile(localStorage.getItem('soilProfile') || 'Monstera');
        setThreshold(Number(localStorage.getItem('soilThreshold') || 30));
        setSimulation(localStorage.getItem('soilSimulation') === 'true');
        const savedLogs = localStorage.getItem('soilManualLogs');
        if (savedLogs) setManualLogs(JSON.parse(savedLogs) as Activity[]);
      } catch {
        setError('Pengaturan lokal dashboard tidak dapat dibaca.');
      }

      if (!supabase) {
        setError('Konfigurasi Supabase belum lengkap. Atur NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY.');
        setIsCheckingSession(false);
        return;
      }

      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        setSession(nextSession);
      });
      unsubscribe = () => subscription.unsubscribe();
      void supabase.auth.getSession().then(({ data, error: sessionError }) => {
        if (cancelled) return;
        if (sessionError) setError(`Gagal memeriksa sesi: ${sessionError.message}`);
        setSession(data.session);
        setIsCheckingSession(false);
      }).catch(() => {
        if (cancelled) return;
        setError('Tidak dapat memeriksa sesi Supabase. Periksa koneksi.');
        setIsCheckingSession(false);
      });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!session || !client) {
      return;
    }

    let cancelled = false;
    const updatePresence = async () => {
      const { error: heartbeatError } = await client
        .from('dashboard_presence')
        .upsert({
          user_id: session.user.id,
          email: session.user.email ?? session.user.id,
          last_seen: new Date().toISOString(),
        }, { onConflict: 'user_id' });

      if (heartbeatError) {
        if (!cancelled) {
          setPresenceError(`Daftar login belum tersedia. Jalankan SQL terbaru dari supabase/schema.sql: ${heartbeatError.message}`);
        }
        return;
      }

      const cutoff = new Date(Date.now() - 90_000).toISOString();
      const { data, error: listError } = await client
        .from('dashboard_presence')
        .select('user_id, email, last_seen')
        .gt('last_seen', cutoff)
        .order('last_seen', { ascending: false });

      if (cancelled) return;
      if (listError) {
        setPresenceError(`Gagal memuat daftar login: ${listError.message}`);
        return;
      }

      setPresenceError('');
      setActiveUsers(data);
    };

    void updatePresence();
    const timer = window.setInterval(() => { void updatePresence(); }, 25_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [session]);

  const load = useCallback(async () => {
    if (!session || simulation) return;
    const result = await fetchDashboardReadings();
    if (result.ok) {
      setReadings(result.readings);
      setError('');
      setNow(Date.now());
      return;
    }
    setError(result.message);
  }, [session, simulation]);

  useEffect(() => {
    if (!session) return;
    const initialLoad = window.setTimeout(() => { void load(); }, 0);
    const timer = window.setInterval(load, POLL_MS);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [session, load]);

  useEffect(() => {
    if (!simulation) return;

    let interval: number | undefined;
    const seedTimer = window.setTimeout(() => {
      setDemoReadings(createDemoReadings());
      setNow(Date.now());
      interval = window.setInterval(() => {
        const createdAt = new Date().toISOString();
        setDemoReadings((current) => {
          const previousValue = current[current.length - 1]?.value ?? 45;
          const drift = previousValue < 35 ? 1 : previousValue > 65 ? -1 : 0;
          const variation = Math.floor(Math.random() * 7) - 3;
          const change = drift + variation || (Math.random() < 0.5 ? -1 : 1);
          const nextValue = Math.min(80, Math.max(20, previousValue + change));
          return [
            ...current.slice(-39),
            { value: nextValue, created_at: createdAt },
          ];
        });
        setNow(Date.now());
      }, POLL_MS);
    }, 0);

    return () => {
      window.clearTimeout(seedTimer);
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, [simulation]);

  const displayedReadings = simulation ? demoReadings : readings;
  const last = displayedReadings[displayedReadings.length - 1];
  const value = last?.value ?? null;
  const level = levelOf(value);
  const age = last && now > 0
    ? now - new Date(last.created_at).getTime()
    : Infinity;
  const online = !simulation && age < ONLINE_WINDOW_MS;

  const values = displayedReadings.map((reading) => reading.value);
  const minimum = values.length ? Math.round(Math.min(...values)) : null;
  const maximum = values.length ? Math.round(Math.max(...values)) : null;
  const average = values.length
    ? Math.round(values.reduce((sum, item) => sum + item, 0) / values.length)
    : null;

  function saveManualLog() {
    const activity: Activity = {
      id: Date.now(),
      title: 'Penyiraman manual dicatat',
      detail: `Pada kelembapan ${value === null ? '--' : Math.round(value)}%`,
      time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    };
    const nextLogs = [activity, ...manualLogs].slice(0, 5);
    setManualLogs(nextLogs);
    try { localStorage.setItem('soilManualLogs', JSON.stringify(nextLogs)); } catch {}
  }

  async function logout() {
    if (!supabase) return;
    const { error: presenceDeleteError } = await supabase
      .from('dashboard_presence')
      .delete()
      .eq('user_id', session?.user.id ?? '');
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      setError(`Gagal keluar: ${signOutError.message}`);
      return;
    }
    if (presenceDeleteError) {
      setPresenceError(`Sesi akan hilang dari daftar aktif dalam 90 detik: ${presenceDeleteError.message}`);
    }
    setPassword('');
    setError('');
    setReadings([]);
  }

  async function handleAuthSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !email.trim() || !password || isAuthenticating) return;

    if (isSignUp && password !== confirmPassword) {
      setError('Konfirmasi password tidak sama.');
      return;
    }

    setIsAuthenticating(true);
    setError('');
    setNotice('');
    try {
      if (isSignUp) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });

        if (signUpError) {
          setError(`Pembuatan akun gagal: ${signUpError.message}`);
          return;
        }

        setPassword('');
        setConfirmPassword('');
        if (data.session) {
          setSession(data.session);
        } else {
          setIsSignUp(false);
          setNotice('Akun berhasil dibuat. Periksa email untuk konfirmasi, lalu masuk.');
        }
        return;
      }

      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError(signInError.message === 'Invalid login credentials'
          ? 'Email atau password salah.'
          : `Login Supabase gagal: ${signInError.message}`);
        return;
      }

      setSession(data.session);
      setPassword('');
      setConfirmPassword('');
    } catch {
      setError(`Tidak dapat menghubungi Supabase Auth saat ${isSignUp ? 'membuat akun' : 'masuk'}. Periksa koneksi dan URL project.`);
    } finally {
      setIsAuthenticating(false);
    }
  }

  function toggleAuthMode() {
    setIsSignUp((current) => !current);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError('');
    setNotice('');
  }

  if (isCheckingSession) {
    return (
      <main className="loading-screen">
        <div className="loader" />
        <span>Memeriksa sesi Supabase...</span>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="login-screen">
        <section className="login-card">
          <div className="brand-mark"><LeafIcon size={34} /></div>
          <h1>Terra Matric</h1>
          <p>{isSignUp ? 'Buat akun untuk mengakses dashboard.' : 'Masuk dengan akun Supabase untuk melihat kondisi tanaman.'}</p>
          <form onSubmit={handleAuthSubmit}>
            <label htmlFor="dashboard-email">Email</label>
            <input
              id="dashboard-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nama@email.com"
              autoComplete="username"
              required
              disabled={isAuthenticating}
            />
            <label htmlFor="dashboard-password">Password</label>
            <div className="password-input-wrap">
              <input
                id="dashboard-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={isSignUp ? 'Buat password' : 'Password akun Supabase'}
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                minLength={isSignUp ? 6 : undefined}
                required
                disabled={isAuthenticating}
              />
              <button
                className="password-toggle"
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                aria-pressed={showPassword}
                disabled={isAuthenticating}
              >
                {showPassword ? 'Sembunyikan' : 'Lihat'}
              </button>
            </div>
            {isSignUp && (
              <>
                <label htmlFor="dashboard-confirm-password">Konfirmasi password</label>
                <input
                  id="dashboard-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Ulangi password"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  disabled={isAuthenticating}
                />
              </>
            )}
            <button type="submit" disabled={isAuthenticating || !email.trim() || !password || !supabase}>
              {isAuthenticating
                ? (isSignUp ? 'Membuat akun...' : 'Memeriksa akun...')
                : (isSignUp ? 'Buat Akun' : 'Masuk Dashboard')}
            </button>
          </form>
          {error && <div className="error-message" role="alert">{error}</div>}
          {notice && <div className="success-message" role="status">{notice}</div>}
          <button className="auth-switch" type="button" onClick={toggleAuthMode} disabled={isAuthenticating}>
            {isSignUp ? 'Kembali ke Login' : 'Membuat akun'}
          </button>
          <div className="login-footnote">
            {isSignUp
              ? 'Password minimal 6 karakter. Anda mungkin perlu mengonfirmasi akun melalui email.'
              : 'Dashboard hanya menampilkan data untuk user terautentikasi.'}
          </div>
        </section>
      </main>
    );
  }

  const activityItems: Activity[] = [
    ...manualLogs,
    ...(last ? [{
      id: -1,
      title: 'Pembacaan sensor',
      detail: `Kelembapan ${Math.round(last.value)}% tercatat`,
      time: new Date(last.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    }] : []),
  ].slice(0, 5);

  return (
    <main className="dashboard-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><LeafIcon size={28} /></div>
          <div>
            <h1>Terra Matric</h1>
            <p>Pot Monstera - Teras Depan</p>
          </div>
        </div>
        <div className="header-actions">
          <div className="session-pill"><i /> Sesi aktif</div>
          <div className="update-time">
            <span>Terakhir update</span>
            <strong>{last ? new Date(last.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '--'}</strong>
          </div>
          <div className={`connection ${simulation ? 'simulated' : online ? 'online' : 'offline'}`}>
            <i />
            {simulation ? 'Data Simulasi' : `ESP32 ${online ? 'Online' : 'Offline'}`}
          </div>
          <button
            className={`demo-toggle ${simulation ? 'active' : ''}`}
            onClick={() => {
              const next = !simulation;
              if (next) {
                setDemoReadings(createDemoReadings());
                setNow(Date.now());
              }
              setSimulation(next);
              try { localStorage.setItem('soilSimulation', String(next)); } catch {}
            }}
          >
            <span />
            Mode Simulasi
          </button>
          <button className="logout-button" onClick={logout}>
            Keluar
          </button>
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}
      {presenceError && <div className="error-banner">{presenceError}</div>}

      <section className="active-users panel" aria-label="Pengguna yang sedang login">
        <div className="active-users-heading">
          <strong>Login aktif</strong>
          <span>{activeUsers.length} user</span>
        </div>
        {activeUsers.length ? (
          <ul>
            {activeUsers.map((user) => (
              <li key={user.user_id}>
                <i />
                <span>{user.email}{user.user_id === session.user.id ? ' (Anda)' : ''}</span>
                <small>Aktif</small>
              </li>
            ))}
          </ul>
        ) : (
          <p>Memuat pengguna aktif...</p>
        )}
      </section>

      <div className="dashboard-grid">
        <div className="left-column">
          <section className="panel moisture-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Pemantauan Tanah</span>
                <h2>Kelembapan Tanah</h2>
              </div>
              <span className="live-pill" style={{ color: level.color, borderColor: `${level.color}55` }}>
                <i style={{ background: level.color }} />
                {level.label}
              </span>
            </div>
            <Gauge value={value} />
          </section>

          <section className="panel recommendation-panel">
            <div className="recommendation-icon" style={{ color: level.color }}>
              <LeafIcon size={26} />
            </div>
            <div className="recommendation-copy">
              <span className="eyebrow">Rekomendasi Perawatan</span>
              <h3>{level.text}</h3>
              <p>{value !== null && value < threshold
                ? `Lebih rendah dari batas kering ${threshold}%`
                : 'Monitoring sensor berjalan setiap beberapa detik.'}</p>
            </div>
            <button className="primary-button" onClick={saveManualLog}>
              <span>✓</span> Catat Sudah Disiram
            </button>
          </section>
        </div>

        <div className="right-column">
          <section className="panel stats-panel">
            <div className="panel-heading compact">
              <h2>Statistik Hari Ini</h2>
              <span className="eyebrow">12 pembacaan</span>
            </div>
            <div className="stat-grid">
              <article><span>Minimum</span><strong>{minimum ?? '--'}<b>%</b></strong><i className="stat-dry" /></article>
              <article><span>Rata-rata</span><strong>{average ?? '--'}<b>%</b></strong><i className="stat-average" /></article>
              <article><span>Maksimum</span><strong>{maximum ?? '--'}<b>%</b></strong><i className="stat-wet" /></article>
            </div>
          </section>

          <section className="panel chart-panel">
            <div className="panel-heading compact">
              <div>
                <span className="eyebrow">12 jam terakhir</span>
                <h2>Grafik Riwayat</h2>
              </div>
              <div className="chart-legend"><i /> Kelembapan</div>
            </div>
            <AreaChart data={displayedReadings} />
          </section>

          <section className="panel settings-panel">
            <div className="panel-heading compact">
              <h2>Pengaturan</h2>
            </div>
            <div className="setting-row">
              <div>
                <strong>Notifikasi Peringatan Kering</strong>
                <span>Peringatan saat kelembapan rendah</span>
              </div>
              <button
                className={`switch ${notifications ? 'on' : ''}`}
                onClick={() => {
                  const next = !notifications;
                  setNotifications(next);
                  try { localStorage.setItem('soilNotifications', String(next)); } catch {}
                }}
                aria-label="Toggle notifikasi"
                aria-pressed={notifications}
              ><span /></button>
            </div>
            <div className="setting-columns">
              <label>
                <span>Profil Tanaman</span>
                <select value={profile} onChange={(event) => {
                  const next = event.target.value;
                  setProfile(next);
                  try { localStorage.setItem('soilProfile', next); } catch {}
                }}>
                  <option>Cabai</option>
                  <option>Monstera</option>
                  <option>Sukulen</option>
                  <option>Custom</option>
                </select>
              </label>
              <label className="threshold-setting">
                <div><span>Batas Minimal</span><strong>{threshold}%</strong></div>
                <input type="range" min="0" max="100" value={threshold} onChange={(event) => {
                  const next = Number(event.target.value);
                  setThreshold(next);
                  try { localStorage.setItem('soilThreshold', String(next)); } catch {}
                }} />
              </label>
            </div>
          </section>

          <section className="panel activity-panel">
            <div className="panel-heading compact">
              <h2>Log Aktivitas Terakhir</h2>
            </div>
            <div className="activity-list">
              {activityItems.length ? activityItems.map((activity) => (
                <article key={`${activity.id}-${activity.time}`}>
                  <div className={`activity-dot ${activity.title.includes('Penyiraman') ? 'manual' : ''}`}>
                    {activity.title.includes('Penyiraman') ? '✓' : '•'}
                  </div>
                  <div><strong>{activity.title}</strong><span>{activity.detail}</span></div>
                  <time>{activity.time}</time>
                </article>
              )) : <p className="muted">Belum ada aktivitas.</p>}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
