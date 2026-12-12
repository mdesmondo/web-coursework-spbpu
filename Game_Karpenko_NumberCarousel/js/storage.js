/*
   storage.js — localStorage (JSON), аватары, SVG-иконки карточек, Web Audio
*/

   (function (global) {
    "use strict";

    var KEYS = {
        SESSION: "nc_authenticated_session_v2",
        USERS: "nc_users_v1",
        LEADERBOARD: "nc_leaderboard_v1",
        LAST_RUN: "nc_last_run_v1",
        SOUND: "nc_sound_enabled_v1"
    };

    var DIFFICULTY_MAP = {
        standard: { label: "Стандарт", speedMult: 1.0, scoreMult: 1.0 },
        fast: { label: "Быстрый", speedMult: 1.25, scoreMult: 1.2 },
        expert: { label: "Эксперт", speedMult: 1.5, scoreMult: 1.4 }
    };

    var AVATARS = [
        {
            id: "pi",
            label: "Пифагор",
            svg: '<svg viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="18" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/><text x="20" y="27" text-anchor="middle" font-size="22" font-weight="800" fill="#1d4ed8">π</text></svg>'
        },
        {
            id: "star",
            label: "Звезда",
            svg: '<svg viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="18" fill="#fef3c7" stroke="#d97706" stroke-width="2"/><polygon points="20,8 23.5,15.5 32,16.5 25.8,22 27.5,30 20,26 12.5,30 14.2,22 8,16.5 16.5,15.5" fill="#f59e0b"/></svg>'
        },
        {
            id: "prism",
            label: "Призма",
            svg: '<svg viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="18" fill="#dcfce7" stroke="#16a34a" stroke-width="2"/><polygon points="20,8 31,28 9,28" fill="#22c55e" stroke="#15803d" stroke-width="2"/></svg>'
        },
        {
            id: "gear",
            label: "Механик",
            svg: '<svg viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="18" fill="#e0f2fe" stroke="#0284c7" stroke-width="2"/><circle cx="20" cy="20" r="7" fill="none" stroke="#0369a1" stroke-width="3.5"/><circle cx="20" cy="20" r="2.5" fill="#0369a1"/></svg>'
        }
    ];

    // Мини-картинки для карточек с числами (требование «Картинки с числами»)
    var CARD_EMBLEMS = [
        '<svg viewBox="0 0 32 32" fill="none"><polygon points="16,3 28,16 16,29 4,16" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/></svg>',
        '<svg viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="11" fill="#dcfce7" stroke="#16a34a" stroke-width="2"/><circle cx="16" cy="16" r="4" fill="#16a34a"/></svg>',
        '<svg viewBox="0 0 32 32" fill="none"><polygon points="16,4 28,26 4,26" fill="#fef3c7" stroke="#d97706" stroke-width="2"/></svg>',
        '<svg viewBox="0 0 32 32" fill="none"><rect x="6" y="6" width="20" height="20" rx="5" fill="#ede9fe" stroke="#7c3aed" stroke-width="2"/></svg>',
        '<svg viewBox="0 0 32 32" fill="none"><polygon points="16,3 19.5,11.5 29,12.5 22,18.5 24,28 16,23 8,28 10,18.5 3,12.5 12.5,11.5" fill="#ffedd5" stroke="#ea580c" stroke-width="1.8"/></svg>',
        '<svg viewBox="0 0 32 32" fill="none"><polygon points="16,4 27,10 27,22 16,28 5,22 5,10" fill="#e0f2fe" stroke="#0284c7" stroke-width="2"/></svg>'
    ];

    function safeRead(key, fallback) {
        try {
            var raw = localStorage.getItem(key);
            if (!raw) return fallback;
            return JSON.parse(raw);
        } catch (err) {
            return fallback;
        }
    }

    function safeWrite(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (err) {
            return false;
        }
    }

    function getSession() {
        try {
            var session = JSON.parse(sessionStorage.getItem(KEYS.SESSION));
            return session && session.authenticated === true && findUser(session.playerName) ? session : null;
        } catch (err) {
            return null;
        }
    }

    function saveSession(sessionObj) {
        try {
            sessionStorage.setItem(KEYS.SESSION, JSON.stringify(sessionObj));
            return true;
        } catch (err) {
            return false;
        }
    }

    function getLeaderboard() {
        var list = safeRead(KEYS.LEADERBOARD, []);
        if (!Array.isArray(list)) return [];

        // В старых версиях у игрока могло остаться несколько строк.
        var players = new Map();
        list.forEach(function (row) {
            var key = normalizePlayerKey(row.playerName);
            var prev = players.get(key);
            if (!prev) {
                players.set(key, row);
                return;
            }

            // При равном счёте выбираем партию с большим числом пройденных уровней.
            var better = Number(row.score) > Number(prev.score) ||
                (Number(row.score) === Number(prev.score) &&
                 (row.levelsPassed || 0) > (prev.levelsPassed || 0));
            var best = better ? row : prev;
            var a = prev.lastRun || prev;
            var b = row.lastRun || row;
            var latest = (b.timestamp || 0) > (a.timestamp || 0) ? b : a;
            players.set(key, Object.assign({}, best, {
                playerKey: key,
                playerName: best.playerName.trim(),
                score: Number(best.score),
                gamesPlayed: (Number(prev.gamesPlayed) || 1) + (Number(row.gamesPlayed) || 1),
                lastRun: latest,
                lastScore: latest.score
            }));
        });

        var result = Array.from(players.values());
        result.sort(function (a, b) {
            return b.score - a.score || (b.timestamp || 0) - (a.timestamp || 0);
        });
        // Повторное чтение уже объединённых записей не увеличивает счётчик.
        if (result.length < list.length) safeWrite(KEYS.LEADERBOARD, result);
        return result;
    }

    function normalizePlayerKey(name) {
        return String(name || "").trim().toLowerCase();
    }

    function addRunRecord(record) {
        var list = getLeaderboard();
        var key = normalizePlayerKey(record.playerName);
        var existingIdx = -1;
        for (var i = 0; i < list.length; i++) {
            if (normalizePlayerKey(list[i].playerName) === key) {
                existingIdx = i;
                break;
            }
        }

        var isNewRecord = true;
        if (existingIdx === -1) {
            // Первый прогон этого игрока — создаём его единственную строку
            var freshEntry = {
                playerKey: key,
                playerName: record.playerName.trim(),
                avatarId: record.avatarId || "pi",
                difficulty: record.difficulty || "standard",
                score: record.score,
                levelsPassed: record.levelsPassed || 0,
                accuracy: record.accuracy || 0,
                penalties: record.penalties || 0,
                timeSpent: record.timeSpent || 0,
                status: record.status || "early",
                gamesPlayed: 1,
                lastScore: record.score,
                timestamp: record.timestamp || Date.now()
            };
            list.push(freshEntry);
        } else {
            // Игрок уже есть в рейтинге — обновляем его единственную строку
            var prev = list[existingIdx];
            var gamesPlayed = (prev.gamesPlayed || 1) + 1;
            var beatScore = record.score > prev.score;
            var sameScoreBetterLevel = record.score === prev.score && (record.levelsPassed || 0) > (prev.levelsPassed || 0);
            isNewRecord = beatScore || sameScoreBetterLevel;

            if (isNewRecord) {
                list[existingIdx] = {
                    playerKey: key,
                    playerName: record.playerName.trim(),
                    avatarId: record.avatarId || prev.avatarId || "pi",
                    difficulty: record.difficulty || prev.difficulty || "standard",
                    score: record.score,
                    levelsPassed: record.levelsPassed || 0,
                    accuracy: record.accuracy || 0,
                    penalties: record.penalties || 0,
                    timeSpent: record.timeSpent || 0,
                    status: record.status || "early",
                    gamesPlayed: gamesPlayed,
                    lastScore: record.score,
                    timestamp: record.timestamp || Date.now()
                };
            } else {
                // Лучший результат остаётся в таблице, обновляем счётчик партий и аватар
                prev.playerKey = key;
                prev.gamesPlayed = gamesPlayed;
                prev.lastScore = record.score;
                prev.avatarId = record.avatarId || prev.avatarId || "pi";
            }
        }

        var entry = existingIdx < 0 ? list[list.length - 1] : list[existingIdx];
        entry.lastRun = record;

        list.sort(function (a, b) {
            if (b.score !== a.score) return b.score - a.score;
            return (b.timestamp || 0) - (a.timestamp || 0);
        });

        record.playerKey = key;
        record.isNewRecord = isNewRecord;
        safeWrite(KEYS.LEADERBOARD, list);
        safeWrite(KEYS.LAST_RUN, record);
        return record;
    }

    function getLastRun(playerName) {
        var last = safeRead(KEYS.LAST_RUN, null);
        var key = normalizePlayerKey(playerName);
        if (!key || (last && normalizePlayerKey(last.playerName) === key)) return last;
        var entry = getLeaderboard().find(function (row) {
            return normalizePlayerKey(row.playerName) === key;
        });
        return entry && entry.lastRun || null;
    }

    function hashPin(playerKey, pin) {
        // Простая локальная хеш-функция (для защиты ПИН-кода в localStorage)
        var raw = "nc_salt::" + playerKey + "::" + String(pin);
        var h = 5381;
        for (var i = 0; i < raw.length; i++) {
            h = ((h << 5) + h) + raw.charCodeAt(i);
            h = h & 0x7fffffff;
        }
        return h.toString(16);
    }

    function getUsers() {
        var map = safeRead(KEYS.USERS, {});
        return Object.assign(Object.create(null), map);
    }

    function findUser(playerName) {
        var key = normalizePlayerKey(playerName);
        if (!key) return null;
        var users = getUsers();
        return users[key] || null;
    }

    function authenticateOrRegister(playerName, pin, avatarId) {
        var cleaned = String(playerName || "").trim();
        var key = normalizePlayerKey(cleaned);
        var users = getUsers();
        var existing = users[key];
        var pinHash = hashPin(key, pin);

        if (existing) {
            if (existing.pinHash !== pinHash) {
                return {
                    ok: false,
                    error: "Имя «" + existing.playerName + "» уже занято другим игроком (неверный ПИН-код). Введите верный ПИН или выберите другое имя."
                };
            }
            existing.avatarId = avatarId || existing.avatarId || "pi";
            safeWrite(KEYS.USERS, users);
            return { ok: true, isNew: false, user: existing };
        }

        var newUser = {
            playerKey: key,
            playerName: cleaned,
            pinHash: pinHash,
            avatarId: avatarId || "pi",
            createdAt: Date.now()
        };
        users[key] = newUser;
        safeWrite(KEYS.USERS, users);
        return { ok: true, isNew: true, user: newUser };
    }

    function clearSession() {
        try {
            sessionStorage.removeItem(KEYS.SESSION);
        } catch (err) {
            // ignore
        }
    }

    function clearLeaderboard() {
        try {
            localStorage.removeItem(KEYS.LEADERBOARD);
            localStorage.removeItem(KEYS.LAST_RUN);
        } catch (err) {
            // ignore
        }
    }

    function getPlayerBest(playerName) {
        if (!playerName) return null;
        var key = normalizePlayerKey(playerName);
        var list = getLeaderboard();
        for (var i = 0; i < list.length; i++) {
            if (normalizePlayerKey(list[i].playerName) === key) {
                return {
                    bestScore: list[i].score,
                    gamesPlayed: list[i].gamesPlayed || 1,
                    maxLevel: list[i].levelsPassed || 0,
                    avatarId: list[i].avatarId || "pi"
                };
            }
        }
        return null;
    }

    function getAvatarById(id) {
        for (var i = 0; i < AVATARS.length; i++) {
            if (AVATARS[i].id === id) return AVATARS[i];
        }
        return AVATARS[0];
    }

    function getCardEmblem(idx) {
        return CARD_EMBLEMS[Math.abs(idx) % CARD_EMBLEMS.length];
    }

    function formatTime(totalSeconds) {
        var sec = Math.max(0, Math.floor(totalSeconds));
        var m = Math.floor(sec / 60);
        var s = sec % 60;
        return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
    }

    function formatDate(timestamp) {
        var d = new Date(timestamp);
        var dd = String(d.getDate()).padStart(2, "0");
        var mm = String(d.getMonth() + 1).padStart(2, "0");
        var yyyy = d.getFullYear();
        var hh = String(d.getHours()).padStart(2, "0");
        var min = String(d.getMinutes()).padStart(2, "0");
        return dd + "." + mm + "." + yyyy + " " + hh + ":" + min;
    }

    // Синтезатор звуков на Web Audio API (работает локально без внешних аудиофайлов)
    var audioCtx = null;
    var soundEnabled = safeRead(KEYS.SOUND, true);

    function ensureAudio() {
        if (!soundEnabled) return null;
        try {
            if (!audioCtx) {
                var Ctx = window.AudioContext || window.webkitAudioContext;
                if (Ctx) audioCtx = new Ctx();
            }
            if (audioCtx && audioCtx.state === "suspended") {
                audioCtx.resume();
            }
            return audioCtx;
        } catch (err) {
            return null;
        }
    }

    function playTone(freq, duration, type, volume, delay) {
        var ctx = ensureAudio();
        if (!ctx) return;
        var now = ctx.currentTime + (delay || 0);
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(volume || 0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration);
    }

    var SoundFX = {
        isEnabled: function () { return !!soundEnabled; },
        toggle: function () {
            soundEnabled = !soundEnabled;
            safeWrite(KEYS.SOUND, soundEnabled);
            return soundEnabled;
        },
        click: function () {
            playTone(520, 0.06, "triangle", 0.05, 0);
        },
        correct: function () {
            playTone(523.25, 0.11, "sine", 0.09, 0);
            playTone(659.25, 0.14, "sine", 0.09, 0.08);
        },
        wrong: function () {
            playTone(210, 0.16, "sawtooth", 0.06, 0);
            playTone(165, 0.18, "sawtooth", 0.06, 0.1);
        },
        levelWin: function () {
            playTone(523.25, 0.12, "triangle", 0.09, 0);
            playTone(659.25, 0.12, "triangle", 0.09, 0.1);
            playTone(783.99, 0.14, "triangle", 0.09, 0.2);
            playTone(1046.5, 0.28, "triangle", 0.1, 0.3);
        },
        gameOver: function () {
            playTone(330, 0.18, "sine", 0.08, 0);
            playTone(277, 0.18, "sine", 0.08, 0.16);
            playTone(220, 0.32, "sine", 0.08, 0.32);
        }
    };

    global.NCStorage = {
        KEYS: KEYS,
        DIFFICULTY_MAP: DIFFICULTY_MAP,
        AVATARS: AVATARS,
        getSession: getSession,
        saveSession: saveSession,
        clearSession: clearSession,
        findUser: findUser,
        authenticateOrRegister: authenticateOrRegister,
        getLeaderboard: getLeaderboard,
        addRunRecord: addRunRecord,
        getLastRun: getLastRun,
        clearLeaderboard: clearLeaderboard,
        normalizePlayerKey: normalizePlayerKey,
        getPlayerBest: getPlayerBest,
        getAvatarById: getAvatarById,
        getCardEmblem: getCardEmblem,
        formatTime: formatTime,
        formatDate: formatDate,
        SoundFX: SoundFX
    };
})(window);
