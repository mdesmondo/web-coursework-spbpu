/*
   game.js — Игровой движок «Числовой карусели» (3 уровня, таймер, события)
*/

   document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    var params = new URLSearchParams(window.location.search);
    var guestLevel = params.get("practice");
    var session;
    if (/^[123]$/.test(guestLevel)) {
        NCStorage.clearSession();
        var difficulty = params.get("difficulty");
        session = {
            playerName: "Гость",
            practiceMode: true,
            startLevel: Number(guestLevel),
            avatarId: NCStorage.getAvatarById(params.get("avatar")).id,
            difficulty: Object.prototype.hasOwnProperty.call(NCStorage.DIFFICULTY_MAP, difficulty) ? difficulty : "standard"
        };
    } else {
        session = NCStorage.getSession();
    }
    if (!session || !session.playerName) {
        // Если игрок открыл game.html напрямую — отправляем на страницу миниавторизации
        window.location.replace("../index.html");
        return;
    }

    window.addEventListener("pageshow", function (event) {
        if (event.persisted && !session.practiceMode) {
            var current = NCStorage.getSession();
            if (!current || current.startedAt !== session.startedAt) window.location.replace("../index.html");
        }
    });

    var diffCfg = NCStorage.DIFFICULTY_MAP[session.difficulty] || NCStorage.DIFFICULTY_MAP.standard;

    // Конфигурация 3 уровней: ускорение, время, множитель баллов
    var LEVEL_CONFIG = {
        1: {
            name: "Уровень 1. Числовая карусель",
            timeLimit: 90,
            baseSpeed: 1.0,
            scoreMult: 1.0,
            roundsCount: 4,
            passThreshold: 3,
            eventInfo: "События: двойной клик (dblclick), наведение (hover-замедление), клавиши 1–8 / Space"
        },
        2: {
            name: "Уровень 2. Зависимости и загадки",
            timeLimit: 75,
            baseSpeed: 1.45,
            scoreMult: 1.5,
            roundsCount: 4,
            passThreshold: 3,
            eventInfo: "События: контекстное меню (ПКМ), клавиши 1–4, наведение (mouseenter)"
        },
        3: {
            name: "Уровень 3. Собери выражение",
            timeLimit: 65,
            baseSpeed: 1.9,
            scoreMult: 2.0,
            roundsCount: 4,
            passThreshold: 3,
            eventInfo: "События: перетаскивание (Drag & Drop), клик по слоту, клавиши Enter / Backspace / R"
        }
    };

    // DOM-элементы
    var hudPlayer = document.getElementById("hudPlayer");
    var topbarPlayerInfo = document.getElementById("topbarPlayerInfo");
    var hudScore = document.getElementById("hudScore");
    var hudCombo = document.getElementById("hudCombo");
    var hudSpeed = document.getElementById("hudSpeed");
    var hudHearts = document.getElementById("hudHearts");
    var hudTimer = document.getElementById("hudTimer");
    var hudTimerTile = document.getElementById("hudTimerTile");
    var timerFill = document.getElementById("timerFill");
    var levelPills = document.getElementById("levelPills");
    var practiceBadge = document.getElementById("practiceBadge");
    var taskTitle = document.getElementById("taskTitle");
    var taskHint = document.getElementById("taskHint");
    var eventBadge = document.getElementById("eventBadge");
    var roundBadge = document.getElementById("roundBadge");
    var gameArena = document.getElementById("gameArena");
    var feedbackBanner = document.getElementById("feedbackBanner");
    var feedbackText = document.getElementById("feedbackText");
    var penaltyCounter = document.getElementById("penaltyCounter");
    var customContextMenu = document.getElementById("customContextMenu");
    var levelModal = document.getElementById("levelModal");
    var modalIcon = document.getElementById("modalIcon");
    var modalTitle = document.getElementById("modalTitle");
    var modalMessage = document.getElementById("modalMessage");
    var modalScore = document.getElementById("modalScore");
    var modalSolved = document.getElementById("modalSolved");
    var modalPenalties = document.getElementById("modalPenalties");
    var modalActions = document.getElementById("modalActions");
    var finishLevelBtn = document.getElementById("finishLevelBtn");
    var endGameBtn = document.getElementById("endGameBtn");
    var soundToggleBtn = document.getElementById("soundToggleBtn");

    // Глобальное состояние партии
    var state = {
        level: 1,
        unlockedLevel: session.practiceMode ? 3 : 1,
        practiceMode: !!session.practiceMode,
        levelsPassed: 0,
        roundIdx: 0,
        rounds: [],
        levelSolved: 0,
        score: 0,
        combo: 0,
        lives: 5,
        maxLives: 5,
        correctActions: 0,
        wrongActions: 0,
        totalPenalties: 0,
        timeLeft: 90,
        levelTimeLimit: 90,
        totalTimeSpent: 0,
        roundDelay: null,
        timerId: null,
        rafId: null,
        isPaused: false,
        isFinished: false,
        // Состояние Уровня 1
        carouselAngle: 0,
        carouselSlowed: false,
        carouselFreezeUntil: 0,
        l1PickedIdx: 0,
        // Состояние Уровня 3
        l3Slots: [],
        l3UsedTileIds: {},
        draggedTileId: null
    };

    var avatarObj = NCStorage.getAvatarById(session.avatarId);
    hudPlayer.innerHTML =
        '<span style="display:inline-flex;width:24px;height:24px;flex-shrink:0;">' + avatarObj.svg + "</span>" +
        '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>';
    hudPlayer.querySelectorAll("span")[1].textContent = session.playerName;
    topbarPlayerInfo.textContent = "Игрок: " + session.playerName + " · Режим: " + diffCfg.label;

    function syncSoundBtn() {
        soundToggleBtn.textContent = NCStorage.SoundFX.isEnabled() ? "Звук: ВКЛ" : "Звук: ВЫКЛ";
    }
    syncSoundBtn();
    soundToggleBtn.addEventListener("click", function () {
        NCStorage.SoundFX.toggle();
        syncSoundBtn();
    });

    function getCurrentSpeedMultiplier() {
        var cfg = LEVEL_CONFIG[state.level];
        return Number((cfg.baseSpeed * diffCfg.speedMult * (1 + state.roundIdx * 0.12)).toFixed(2));
    }

    function getCurrentScoreMultiplier() {
        var cfg = LEVEL_CONFIG[state.level];
        return Number((cfg.scoreMult * diffCfg.scoreMult).toFixed(2));
    }

    function updateHUD() {
        hudScore.textContent = state.score;
        hudCombo.textContent = "×" + (1 + Math.min(state.combo, 5));
        hudSpeed.textContent = getCurrentSpeedMultiplier().toFixed(2) + "×";

        var heartsStr = "";
        for (var i = 0; i < state.maxLives; i++) {
            heartsStr += i < state.lives ? "♥" : "♡";
        }
        hudHearts.textContent = heartsStr;

        if (state.practiceMode) {
            hudTimerTile.querySelector(".hud-label").textContent = "Режим";
            hudTimer.textContent = "Без таймера";
            hudTimer.style.fontSize = "14px";
            timerFill.parentElement.style.display = "none";
        } else {
            hudTimer.textContent = NCStorage.formatTime(state.timeLeft);
            var pct = Math.max(0, (state.timeLeft / state.levelTimeLimit) * 100);
            timerFill.style.width = pct + "%";

            var isWarn = state.timeLeft <= 15;
            hudTimerTile.classList.toggle("timer-warn", isWarn);
            timerFill.classList.toggle("warn", isWarn);
        }

        penaltyCounter.textContent = "Штрафы: " + state.totalPenalties;

        if (practiceBadge) {
            practiceBadge.style.display = state.practiceMode ? "inline-flex" : "none";
        }

        // Обновление индикаторов уровней
        var pills = levelPills.querySelectorAll(".level-pill");
        pills.forEach(function (pill) {
            var lvl = Number(pill.dataset.level);
            pill.disabled = lvl > state.unlockedLevel;
            pill.classList.remove("current", "passed", "locked");
            if (lvl === state.level) {
                pill.classList.add("current");
            } else if (lvl <= state.levelsPassed) {
                pill.classList.add("passed");
            } else if (lvl > state.unlockedLevel) {
                pill.classList.add("locked");
            }
        });
    }

    function setFeedback(text, kind) {
        feedbackBanner.className = "feedback-banner" + (kind ? " " + kind : "");
        feedbackText.textContent = text;
    }

    function spawnFloatingScore(text, isPlus, x, y) {
        var el = document.createElement("div");
        el.className = "floating-score " + (isPlus ? "plus" : "minus");
        el.textContent = text;
        el.style.left = (x || gameArena.clientWidth / 2) + "px";
        el.style.top = (y || 140) + "px";
        gameArena.appendChild(el);
        setTimeout(function () {
            if (el.parentNode) el.parentNode.removeChild(el);
        }, 950);
    }

    function awardPoints(basePoints, label, x, y) {
        state.combo += 1;
        state.correctActions += 1;
        var mult = getCurrentScoreMultiplier();
        var comboBonus = Math.min(state.combo - 1, 5) * 20;
        var gained = Math.round(basePoints * mult + comboBonus);
        state.score += gained;
        NCStorage.SoundFX.correct();
        spawnFloatingScore("+" + gained, true, x, y);
        setFeedback((label || "Верно!") + " (+" + gained + " очк.)", "ok");
        updateHUD();
    }

    function applyPenalty(reason, x, y) {
        state.combo = 0;
        state.wrongActions += 1;
        state.totalPenalties += 1;
        state.lives = Math.max(0, state.lives - 1);
        var penalty = Math.round(30 * getCurrentScoreMultiplier());
        state.score -= penalty;
        NCStorage.SoundFX.wrong();
        spawnFloatingScore("−" + penalty, false, x, y);
        setFeedback(reason + " (штраф −" + penalty + " очк.)", "err");
        updateHUD();

        // Проверка окончания игры по жизням или критическому штрафу
        if (state.lives <= 0) {
            finalizeGame("loss", "Закончились все попытки (жизни).");
        } else if (state.score <= -100) {
            finalizeGame("loss", "Счёт опустился ниже критического порога (−100).");
        }
    }

    function stopTimers() {
        clearTimeout(state.roundDelay);
        state.roundDelay = null;
        if (state.timerId) {
            clearInterval(state.timerId);
            state.timerId = null;
        }
        if (state.rafId) {
            cancelAnimationFrame(state.rafId);
            state.rafId = null;
        }
        hideContextMenu();
    }

    function startLevelTimer() {
        if (state.timerId) clearInterval(state.timerId);
        state.timerId = setInterval(function () {
            if (state.isPaused || state.isFinished) return;
            state.timeLeft -= 1;
            state.totalTimeSpent += 1;
            updateHUD();
            if (state.timeLeft <= 0) {
                finalizeGame("timeout", "Время на прохождение уровня вышло!");
            }
        }, 1000);
    }

    function startLevel(lvlNum) {
        stopTimers();
        state.level = lvlNum;
        state.roundIdx = 0;
        state.levelSolved = 0;
        state.isPaused = false;

        var cfg = LEVEL_CONFIG[lvlNum];
        state.levelTimeLimit = Math.max(35, Math.round(cfg.timeLimit / Math.sqrt(diffCfg.speedMult)));
        state.timeLeft = state.levelTimeLimit;

        if (lvlNum === 1) {
            state.rounds = NCLevels.generateLevel1Rounds(cfg.roundsCount);
        } else if (lvlNum === 2) {
            state.rounds = NCLevels.generateLevel2Rounds(cfg.roundsCount);
        } else {
            state.rounds = NCLevels.generateLevel3Rounds(cfg.roundsCount);
        }

        eventBadge.textContent = cfg.eventInfo;
        updateHUD();
        if (!state.practiceMode) startLevelTimer();
        renderCurrentRound();
    }

    function advanceRound() {
        state.levelSolved += 1;
        state.roundIdx += 1;
        var cfg = LEVEL_CONFIG[state.level];
        if (state.roundIdx >= cfg.roundsCount) {
            // Бонус за оставшееся время
            var timeBonus = state.practiceMode ? 0 : Math.round(state.timeLeft * 2 * getCurrentScoreMultiplier());
            state.score += timeBonus;
            finishCurrentLevel(false, timeBonus);
        } else {
            state.roundDelay = setTimeout(function () {
                state.roundDelay = null;
                if (!state.isFinished && !state.isPaused) {
                    renderCurrentRound();
                }
            }, 520);
        }
    }

    /* ======================================================================
       ОТРИСОВКА РАУНДОВ ПО УРОВНЯМ
       ====================================================================== */
    function renderCurrentRound() {
        if (state.rafId) {
            cancelAnimationFrame(state.rafId);
            state.rafId = null;
        }
        hideContextMenu();
        gameArena.innerHTML = "";

        var cfg = LEVEL_CONFIG[state.level];
        var round = state.rounds[state.roundIdx];
        roundBadge.textContent = "Раунд " + (state.roundIdx + 1) + " / " + cfg.roundsCount;
        updateHUD();

        if (state.level === 1) {
            renderLevel1(round);
        } else if (state.level === 2) {
            renderLevel2(round);
        } else {
            renderLevel3(round);
        }
    }

    /* ---------- УРОВЕНЬ 1: ЧИСЛОВАЯ КАРУСЕЛЬ (dblclick + hover + keys) ---------- */
    function renderLevel1(round) {
        state.l1PickedIdx = 0;
        state.carouselSlowed = false;
        taskTitle.textContent = round.ruleTitle;
        taskHint.textContent =
            "Наведите курсор на карточку, чтобы замедлить карусель, и сделайте ДВОЙНОЙ КЛИК по нужному числу (или нажмите клавишу 1–8; Space — пауза вращения).";
        setFeedback("Найдите " + round.expectedOrder.length + " числа в правильном порядке.", "info");

        var tray = document.createElement("div");
        tray.className = "picked-tray";
        tray.id = "l1PickedTray";
        tray.innerHTML = "<span>Выбрано по порядку:</span>";
        gameArena.appendChild(tray);

        var stage = document.createElement("div");
        stage.className = "carousel-arena";

        var orbit = document.createElement("div");
        orbit.className = "carousel-orbit";
        stage.appendChild(orbit);

        var hub = document.createElement("div");
        hub.className = "carousel-center-hub";
        hub.innerHTML =
            '<span class="hub-step">Цель</span>' +
            '<span class="hub-progress" id="l1HubProg">0 / ' + round.expectedOrder.length + "</span>" +
            '<span class="hub-sub">Двойной клик</span>';
        stage.appendChild(hub);

        var cardEls = [];
        round.cards.forEach(function (card, idx) {
            var el = document.createElement("div");
            el.className = "carousel-item";
            el.dataset.value = card.value;
            el.dataset.hotkey = card.hotkey;
            el.title = "Двойной клик или клавиша " + card.hotkey;
            el.innerHTML =
                '<span class="item-hotkey">' + card.hotkey + "</span>" +
                '<span class="item-svg">' + NCStorage.getCardEmblem(card.emblemIndex) + "</span>" +
                '<span class="item-num">' + card.value + "</span>";

            // Событие 1: наведение (замедляет карусель)
            el.addEventListener("mouseenter", function () {
                state.carouselSlowed = true;
            });
            el.addEventListener("mouseleave", function () {
                state.carouselSlowed = false;
            });

            // Событие 2: двойной клик (выбор числа)
            el.addEventListener("dblclick", function (ev) {
                ev.preventDefault();
                handleLevel1Pick(round, card.value, el);
            });

            stage.appendChild(el);
            cardEls.push(el);
        });

        gameArena.appendChild(stage);

        // Анимация вращения карусели через requestAnimationFrame
        var lastTs = performance.now();
        function animateCarousel(now) {
            if (state.isFinished || state.level !== 1) return;
            var dt = Math.min(0.05, (now - lastTs) / 1000);
            lastTs = now;

            if (!state.isPaused && now > state.carouselFreezeUntil) {
                var speedFactor = getCurrentSpeedMultiplier();
                var angularVel = 0.55 * speedFactor * (state.carouselSlowed ? 0.22 : 1.0);
                state.carouselAngle += angularVel * dt;
            }

            var w = stage.clientWidth || 640;
            var h = stage.clientHeight || 374;
            var cx = w / 2;
            var cy = h / 2;
            var rx = Math.min(185, w * 0.34);
            var ry = Math.min(138, h * 0.37);

            for (var i = 0; i < cardEls.length; i++) {
                var theta = state.carouselAngle + (i / cardEls.length) * Math.PI * 2;
                var x = cx + Math.cos(theta) * rx;
                var y = cy + Math.sin(theta) * ry;
                cardEls[i].style.left = x + "px";
                cardEls[i].style.top = y + "px";
            }

            state.rafId = requestAnimationFrame(animateCarousel);
        }
        state.rafId = requestAnimationFrame(animateCarousel);
    }

    function handleLevel1Pick(round, value, el) {
        if (state.roundDelay || state.isPaused || state.isFinished || el.classList.contains("is-picked")) return;

        var rect = el.getBoundingClientRect();
        var arenaRect = gameArena.getBoundingClientRect();
        var fx = rect.left - arenaRect.left + rect.width / 2;
        var fy = rect.top - arenaRect.top;

        var expected = round.expectedOrder[state.l1PickedIdx];
        if (value === expected) {
            el.classList.add("is-picked");
            state.l1PickedIdx += 1;

            var chip = document.createElement("span");
            chip.className = "picked-chip";
            chip.textContent = value;
            var tray = document.getElementById("l1PickedTray");
            if (tray) tray.appendChild(chip);

            var hubProg = document.getElementById("l1HubProg");
            if (hubProg) hubProg.textContent = state.l1PickedIdx + " / " + round.expectedOrder.length;

            awardPoints(45, "Точно! Число " + value + " на своём месте", fx, fy);

            if (state.l1PickedIdx >= round.expectedOrder.length) {
                awardPoints(60, "Последовательность собрана!", fx, fy);
                advanceRound();
            }
        } else {
            el.classList.remove("is-wrong");
            void el.offsetWidth;
            el.classList.add("is-wrong");
            applyPenalty("Неверное число или порядок! Ожидалось другое число", fx, fy);
        }
    }

    /* ---------- УРОВЕНЬ 2: ЗАВИСИМОСТИ И ЗАГАДКИ (contextmenu + keys + mousemove) ---------- */
    function renderLevel2(round) {
        taskTitle.textContent = round.title;
        taskHint.textContent =
            "Нажмите ПРАВОЙ кнопкой мыши (ПКМ) по синей карточке «?» или по любой карточке ответа, чтобы открыть контекстное меню выбора, либо нажмите клавишу 1–4.";
        setFeedback("Определите закономерность и выберите правильный вариант.", "info");

        var speed = getCurrentSpeedMultiplier();
        var animDur = Math.max(1.1, (2.6 / speed)).toFixed(2) + "s";

        var wrap = document.createElement("div");
        wrap.className = "seq-stage";

        if (round.type === "riddle") {
            var rBox = document.createElement("div");
            rBox.className = "riddle-visual-box";
            rBox.innerHTML = round.svg + '<div class="riddle-text"></div>';
            rBox.querySelector(".riddle-text").textContent = round.riddleText;
            wrap.appendChild(rBox);
        } else {
            var row = document.createElement("div");
            row.className = "sequence-row";
            round.sequence.forEach(function (num, i) {
                var card = document.createElement("div");
                card.className = "seq-card";
                card.style.animationDuration = animDur;
                card.style.animationDelay = (i * 0.16) + "s";
                card.textContent = num;
                row.appendChild(card);
            });

            var mystery = document.createElement("div");
            mystery.className = "seq-card seq-mystery";
            mystery.innerHTML = "<span>?</span><small>ПКМ</small>";
            mystery.title = "Нажмите правой кнопкой мыши для вызова контекстного меню";
            mystery.addEventListener("contextmenu", function (ev) {
                ev.preventDefault();
                openContextMenu(ev.clientX, ev.clientY, round);
            });
            row.appendChild(mystery);
            wrap.appendChild(row);
        }

        // Карточки вариантов (поддерживают ПКМ -> контекстное меню и двойной клик/клавиши 1-4)
        var grid = document.createElement("div");
        grid.className = "seq-options-grid";

        round.options.forEach(function (opt, idx) {
            var card = document.createElement("div");
            card.className = "seq-option-card";
            card.dataset.optIndex = idx;
            card.style.animationDuration = animDur;
            card.style.animationDelay = (idx * 0.2) + "s";
            card.innerHTML =
                '<span class="seq-option-key">' + (idx + 1) + "</span>" +
                '<div class="seq-option-main">' +
                '<span class="seq-option-val">' + opt.value + "</span>" +
                '<span class="seq-option-sub">' + opt.label + "</span>" +
                "</div>";

            card.addEventListener("contextmenu", function (ev) {
                ev.preventDefault();
                openContextMenu(ev.clientX, ev.clientY, round);
            });

            // Простая подсветка активного варианта при наведении (mouseenter/mouseleave)
            card.addEventListener("mouseenter", function () {
                setFeedback("Вариант " + (idx + 1) + ": " + opt.value + " (" + opt.label + "). Нажмите ПКМ или клавишу " + (idx + 1) + ".", "info");
            });

            grid.appendChild(card);
        });

        wrap.appendChild(grid);

        var hintRow = document.createElement("div");
        hintRow.style.fontSize = "13px";
        hintRow.style.color = "#52637a";
        hintRow.textContent = "Подсказка: вызовите контекстное меню правой кнопкой мыши (ПКМ) по полю или нажмите клавиши 1, 2, 3, 4.";
        wrap.appendChild(hintRow);

        // ПКМ в любом месте арены на уровне 2 тоже открывает контекстное меню
        wrap.addEventListener("contextmenu", function (ev) {
            ev.preventDefault();
            openContextMenu(ev.clientX, ev.clientY, round);
        });

        gameArena.appendChild(wrap);
    }

    function openContextMenu(clientX, clientY, round) {
        if (state.roundDelay || state.isPaused || state.isFinished) return;
        customContextMenu.innerHTML = "";

        var title = document.createElement("div");
        title.className = "ctx-title";
        title.textContent = "Выберите ответ (ПКМ-меню)";
        customContextMenu.appendChild(title);

        round.options.forEach(function (opt, idx) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "ctx-item";
            btn.innerHTML =
                "<span><strong>" + opt.value + "</strong> — " + opt.label + "</span>" +
                '<span style="font-size:11px;color:#64748b;">[' + (idx + 1) + "]</span>";
            btn.addEventListener("click", function () {
                hideContextMenu();
                handleLevel2Answer(round, idx);
            });
            customContextMenu.appendChild(btn);
        });

        var menuW = 260;
        var menuH = 220;
        var left = Math.min(clientX, window.innerWidth - menuW - 12);
        var top = Math.min(clientY, window.innerHeight - menuH - 12);
        customContextMenu.style.left = Math.max(8, left) + "px";
        customContextMenu.style.top = Math.max(8, top) + "px";
        customContextMenu.classList.add("open");
    }

    function hideContextMenu() {
        customContextMenu.classList.remove("open");
    }

    document.addEventListener("click", function (ev) {
        if (!customContextMenu.contains(ev.target)) {
            hideContextMenu();
        }
    });

    function handleLevel2Answer(round, optIdx) {
        if (state.roundDelay || state.isPaused || state.isFinished) return;
        var opt = round.options[optIdx];
        if (!opt) return;
        var card = gameArena.querySelector('.seq-option-card[data-opt-index="' + optIdx + '"]');
        var fx = gameArena.clientWidth / 2;
        var fy = 150;
        if (card) {
            var r = card.getBoundingClientRect();
            var ar = gameArena.getBoundingClientRect();
            fx = r.left - ar.left + r.width / 2;
            fy = r.top - ar.top;
        }

        if (opt.isCorrect) {
            if (card) card.classList.add("is-correct");
            awardPoints(120, "Верно! " + round.explanation, fx, fy);
            advanceRound();
        } else {
            if (card) {
                card.classList.remove("is-wrong");
                void card.offsetWidth;
                card.classList.add("is-wrong");
            }
            applyPenalty("Неверная зависимость или число!", fx, fy);
        }
    }

    /* ---------- УРОВЕНЬ 3: СОБЕРИ ВЫРАЖЕНИЕ (Drag & Drop + Enter/Backspace/R) ---------- */
    function renderLevel3(round) {
        state.l3Slots = round.slotPattern.map(function () { return null; });
        state.l3UsedTileIds = {};

        taskTitle.textContent = "Соберите арифметическое выражение, равное " + round.target;
        taskHint.textContent =
            "Перетащите (Drag & Drop) числа в квадратные слоты и знаки операций в круглые слоты. Клик по заполненному слоту возвращает плитку. Клавиша Enter — проверить.";
        setFeedback("Учитывается стандартный приоритет операций (× и ÷ выполняются раньше + и −).", "info");

        var speed = getCurrentSpeedMultiplier();
        var animDur = Math.max(0.9, (2.5 / speed)).toFixed(2) + "s";

        var wrap = document.createElement("div");
        wrap.className = "expr-stage";

        // Ряд слотов + равно + цель
        var slotsRow = document.createElement("div");
        slotsRow.className = "expr-slots-row";
        slotsRow.id = "l3SlotsRow";

        round.slotPattern.forEach(function (kind, idx) {
            var slot = document.createElement("div");
            slot.className = "expr-slot " + (kind === "op" ? "slot-op" : "slot-num");
            slot.dataset.slotIdx = idx;
            slot.dataset.slotKind = kind;
            slot.textContent = kind === "op" ? "∘" : "_";
            slot.title = kind === "op" ? "Перетащите знак операции" : "Перетащите число";

            slot.addEventListener("dragover", function (ev) {
                ev.preventDefault();
                slot.classList.add("drag-over");
            });
            slot.addEventListener("dragleave", function () {
                slot.classList.remove("drag-over");
            });
            slot.addEventListener("drop", function (ev) {
                ev.preventDefault();
                slot.classList.remove("drag-over");
                var tileId = ev.dataTransfer.getData("text/plain") || state.draggedTileId;
                placeTileInSlot(round, tileId, idx);
            });
            slot.addEventListener("click", function () {
                clearSlot(idx);
            });

            slotsRow.appendChild(slot);
        });

        var eq = document.createElement("span");
        eq.className = "expr-equals";
        eq.textContent = "=";
        slotsRow.appendChild(eq);

        var targetEl = document.createElement("div");
        targetEl.className = "expr-target-num";
        targetEl.textContent = round.target;
        slotsRow.appendChild(targetEl);

        wrap.appendChild(slotsRow);

        // Пул перетаскиваемых плиток
        var pool = document.createElement("div");
        pool.className = "expr-pool";
        pool.id = "l3Pool";

        round.tiles.forEach(function (tile, idx) {
            var el = document.createElement("div");
            el.className = "drag-tile " + (tile.kind === "op" ? "tile-op" : "tile-num");
            el.draggable = true;
            el.dataset.tileId = tile.id;
            el.dataset.tileKind = tile.kind;
            el.textContent = tile.value;
            el.style.animationDuration = animDur;
            el.style.animationDelay = (idx * 0.18) + "s";

            el.addEventListener("dragstart", function (ev) {
                state.draggedTileId = tile.id;
                el.classList.add("dragging");
                if (ev.dataTransfer) {
                    ev.dataTransfer.setData("text/plain", tile.id);
                    ev.dataTransfer.effectAllowed = "move";
                }
            });
            el.addEventListener("dragend", function () {
                el.classList.remove("dragging");
                state.draggedTileId = null;
            });

            // Удобный запасной клик: поместить в первый пустой подходящий слот
            el.addEventListener("dblclick", function () {
                for (var s = 0; s < round.slotPattern.length; s++) {
                    if (round.slotPattern[s] === tile.kind && !state.l3Slots[s]) {
                        placeTileInSlot(round, tile.id, s);
                        break;
                    }
                }
            });

            pool.appendChild(el);
        });

        wrap.appendChild(pool);

        // Кнопки проверки и сброса
        var actions = document.createElement("div");
        actions.className = "expr-actions";

        var checkBtn = document.createElement("button");
        checkBtn.type = "button";
        checkBtn.className = "btn btn-primary";
        checkBtn.textContent = "Проверить выражение (Enter)";
        checkBtn.addEventListener("click", function () {
            checkLevel3Expression(round);
        });

        var resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "btn btn-secondary";
        resetBtn.textContent = "Очистить слоты (R)";
        resetBtn.addEventListener("click", function () {
            resetAllSlots();
        });

        actions.appendChild(checkBtn);
        actions.appendChild(resetBtn);
        wrap.appendChild(actions);

        gameArena.appendChild(wrap);
    }

    function findTile(round, tileId) {
        for (var i = 0; i < round.tiles.length; i++) {
            if (round.tiles[i].id === tileId) return round.tiles[i];
        }
        return null;
    }

    function syncLevel3DOM() {
        var slots = gameArena.querySelectorAll(".expr-slot");
        slots.forEach(function (slot) {
            var idx = Number(slot.dataset.slotIdx);
            var item = state.l3Slots[idx];
            if (item) {
                slot.textContent = item.value;
                slot.classList.add("filled");
            } else {
                slot.textContent = slot.dataset.slotKind === "op" ? "∘" : "_";
                slot.classList.remove("filled");
            }
        });

        var tiles = gameArena.querySelectorAll(".drag-tile");
        tiles.forEach(function (t) {
            t.classList.toggle("used", !!state.l3UsedTileIds[t.dataset.tileId]);
        });
    }

    function placeTileInSlot(round, tileId, slotIdx) {
        var tile = findTile(round, tileId);
        if (!tile || state.l3UsedTileIds[tile.id]) return;

        var expectedKind = round.slotPattern[slotIdx];
        if (tile.kind !== expectedKind) {
            setFeedback(
                expectedKind === "op"
                    ? "В круглый слот нужно перетащить знак операции (+, −, ×, ÷)."
                    : "В квадратный слот нужно перетащить число.",
                "err"
            );
            NCStorage.SoundFX.wrong();
            return;
        }

        // Если в слоте уже была плитка — возвращаем её в пул
        if (state.l3Slots[slotIdx]) {
            delete state.l3UsedTileIds[state.l3Slots[slotIdx].id];
        }
        state.l3Slots[slotIdx] = tile;
        state.l3UsedTileIds[tile.id] = true;
        NCStorage.SoundFX.click();
        syncLevel3DOM();
    }

    function clearSlot(slotIdx) {
        var item = state.l3Slots[slotIdx];
        if (!item) return;
        delete state.l3UsedTileIds[item.id];
        state.l3Slots[slotIdx] = null;
        NCStorage.SoundFX.click();
        syncLevel3DOM();
    }

    function resetAllSlots() {
        state.l3Slots = state.l3Slots.map(function () { return null; });
        state.l3UsedTileIds = {};
        syncLevel3DOM();
    }

    function checkLevel3Expression(round) {
        if (state.roundDelay || state.isPaused || state.isFinished) return;
        for (var i = 0; i < state.l3Slots.length; i++) {
            if (!state.l3Slots[i]) {
                setFeedback("Заполните все слоты выражения перед проверкой!", "err");
                NCStorage.SoundFX.wrong();
                return;
            }
        }

        var tokens = state.l3Slots.map(function (t) { return t.value; });
        var evaluated = NCLevels.evaluateTokens(tokens);
        var exprStr = tokens.join(" ");

        if (evaluated === round.target) {
            awardPoints(160, "Отлично! " + exprStr + " = " + round.target, gameArena.clientWidth / 2, 110);
            advanceRound();
        } else {
            var reason =
                evaluated === null
                    ? "Выражение «" + exprStr + "» не делится нацело."
                    : "Получилось " + exprStr + " = " + evaluated + ", а нужно " + round.target + ".";
            applyPenalty(reason, gameArena.clientWidth / 2, 110);
        }
    }

    /* ======================================================================
       ГЛОБАЛЬНЫЕ СОБЫТИЯ КЛАВИАТУРЫ (keydown)
       ====================================================================== */
    document.addEventListener("keydown", function (ev) {
        if (state.roundDelay || state.isPaused || state.isFinished) return;

        if (ev.key === "Escape") {
            hideContextMenu();
            return;
        }

        var round = state.rounds[state.roundIdx];
        if (!round) return;

        if (state.level === 1) {
            if (ev.code === "Space") {
                ev.preventDefault();
                state.carouselFreezeUntil = performance.now() + 2000;
                setFeedback("Магнитная пауза карусели на 2 секунды!", "info");
                return;
            }
            var numKey = Number(ev.key);
            if (numKey >= 1 && numKey <= 8) {
                var targetEl = gameArena.querySelector('.carousel-item[data-hotkey="' + numKey + '"]');
                if (targetEl) {
                    handleLevel1Pick(round, Number(targetEl.dataset.value), targetEl);
                }
            }
        } else if (state.level === 2) {
            var optKey = Number(ev.key);
            if (optKey >= 1 && optKey <= 4) {
                hideContextMenu();
                handleLevel2Answer(round, optKey - 1);
            }
        } else if (state.level === 3) {
            if (ev.key === "Enter") {
                ev.preventDefault();
                checkLevel3Expression(round);
            } else if (ev.key === "Backspace") {
                for (var s = state.l3Slots.length - 1; s >= 0; s--) {
                    if (state.l3Slots[s]) {
                        clearSlot(s);
                        break;
                    }
                }
            } else if (ev.key === "r" || ev.key === "R" || ev.key === "к" || ev.key === "К") {
                resetAllSlots();
            }
        }
    });

    /* ======================================================================
       ЗАВЕРШЕНИЕ УРОВНЯ И ПЕРЕХОД / ЗАВЕРШЕНИЕ ИГРЫ
       ====================================================================== */
    function finishCurrentLevel(wasEarly, timeBonus) {
        stopTimers();
        state.isPaused = true;

        var cfg = LEVEL_CONFIG[state.level];
        var passed = state.levelSolved >= cfg.passThreshold;

        if (passed && state.level > state.levelsPassed) {
            state.levelsPassed = state.level;
            state.unlockedLevel = Math.min(3, state.level + 1);
        }

        // Если пройден финальный 3-й уровень — сразу победа!
        if (passed && state.level === 3) {
            NCStorage.SoundFX.levelWin();
            finalizeGame("win", state.practiceMode ? "Вы прошли третий тренировочный уровень!" : "Поздравляем! Вы успешно прошли все 3 уровня «Числовой карусели»!");
            return;
        }

        if (passed) {
            NCStorage.SoundFX.levelWin();
            modalIcon.textContent = "🏆";
            modalTitle.textContent = "Уровень " + state.level + " пройден!";
            modalMessage.textContent =
                (timeBonus ? "Бонус за время: +" + timeBonus + " очк. " : "") +
                "Открыт доступ к Уровню " + (state.level + 1) + " с повышенной скоростью и множителем очков.";
        } else {
            NCStorage.SoundFX.wrong();
            modalIcon.textContent = "🔒";
            modalTitle.textContent = wasEarly ? "Уровень завершён досрочно" : "Уровень не пройден";
            modalMessage.textContent =
                "Для перехода на следующий уровень нужно решить минимум " + cfg.passThreshold +
                " из " + cfg.roundsCount + " раундов. Следующий уровень пока заблокирован.";
        }

        modalScore.textContent = state.score;
        modalSolved.textContent = state.levelSolved + " / " + cfg.roundsCount;
        modalPenalties.textContent = state.totalPenalties;

        modalActions.innerHTML = "";

        if (passed && state.level < 3) {
            var nextBtn = document.createElement("button");
            nextBtn.type = "button";
            nextBtn.className = "btn btn-success";
            nextBtn.textContent = "Перейти на Уровень " + (state.level + 1) + " →";
            nextBtn.addEventListener("click", function () {
                levelModal.classList.remove("open");
                startLevel(state.level + 1);
            });
            modalActions.appendChild(nextBtn);
        } else {
            var lockedBtn = document.createElement("button");
            lockedBtn.type = "button";
            lockedBtn.className = "btn btn-secondary";
            lockedBtn.disabled = true;
            lockedBtn.textContent = "Следующий уровень закрыт";
            modalActions.appendChild(lockedBtn);
        }

        var retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "btn btn-primary";
        retryBtn.textContent = "Повторить Уровень " + state.level;
        retryBtn.addEventListener("click", function () {
            levelModal.classList.remove("open");
            startLevel(state.level);
        });
        modalActions.appendChild(retryBtn);

        var finishBtn = document.createElement("button");
        finishBtn.type = "button";
        finishBtn.className = "btn btn-danger";
        finishBtn.textContent = state.practiceMode ? "Завершить тренировку" : "Сохранить и в рейтинг";
        finishBtn.addEventListener("click", function () {
            levelModal.classList.remove("open");
            finalizeGame("early", "Партия завершена игроком после Уровня " + state.level + ".");
        });
        modalActions.appendChild(finishBtn);

        levelModal.classList.add("open");
        updateHUD();
    }

    function finalizeGame(status, reasonText) {
        if (state.isFinished) return;
        state.isFinished = true;
        stopTimers();

        if (status === "win") {
            NCStorage.SoundFX.levelWin();
        } else {
            NCStorage.SoundFX.gameOver();
        }

        var totalAttempts = state.correctActions + state.wrongActions;
        var accuracy = totalAttempts > 0 ? Math.round((state.correctActions / totalAttempts) * 100) : 0;

        var record = {
            id: "run_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
            playerName: session.playerName,
            avatarId: session.avatarId || "pi",
            difficulty: session.difficulty || "standard",
            score: state.score,
            levelsPassed: state.levelsPassed,
            reachedLevel: state.level,
            accuracy: accuracy,
            penalties: state.totalPenalties,
            timeSpent: state.totalTimeSpent,
            status: status,
            reason: reasonText,
            timestamp: Date.now()
        };

        if (!state.practiceMode && session.authenticated === true) {
            NCStorage.addRunRecord(record);
        }

        modalIcon.textContent = status === "win" ? "🎉" : status === "timeout" ? "⏱️" : "📊";
        modalTitle.textContent =
            status === "win" ? "Победа!" :
            status === "timeout" ? "Время вышло" :
            status === "loss" ? "Игра окончена" : "Партия завершена";
        modalMessage.textContent = state.practiceMode
            ? reasonText + " Тренировочный режим: результат не записан в общий рейтинг."
            : reasonText + " Результат сохранён в localStorage (JSON).";
        modalScore.textContent = record.score;
        modalSolved.textContent = state.practiceMode ? state.levelSolved + " / 4 раундов" : record.levelsPassed + " / 3 ур.";
        modalPenalties.textContent = record.penalties;

        modalActions.innerHTML = "";

        var goRating = document.createElement("button");
        goRating.type = "button";
        goRating.className = "btn btn-primary";
        goRating.textContent = "Перейти к рейтингу →";
        goRating.addEventListener("click", function () {
            window.location.href = "rating.html";
        });

        var restartSame = document.createElement("button");
        restartSame.type = "button";
        restartSame.className = "btn btn-secondary";
        restartSame.textContent = state.practiceMode ? "Войти для рейтинговой игры" : "Играть снова";
        restartSame.addEventListener("click", function () {
            if (state.practiceMode) {
                window.location.href = "../index.html#authForm";
                return;
            }
            window.location.reload();
        });

        modalActions.appendChild(goRating);
        modalActions.appendChild(restartSame);
        levelModal.classList.add("open");
    }

    // Кнопки досрочного завершения уровня и игры
    finishLevelBtn.addEventListener("click", function () {
        if (state.isFinished || state.isPaused) return;
        finishCurrentLevel(true, 0);
    });

    endGameBtn.addEventListener("click", function () {
        if (state.isFinished) return;
        finalizeGame("early", "Игрок завершил игру досрочно на Уровне " + state.level + ".");
    });

    // Переключение между уровнями (перескок на закрытый уровень отключает запись в рейтинг)
    levelPills.addEventListener("click", function (ev) {
        var pill = ev.target.closest(".level-pill");
        if (!pill || state.isFinished) return;
        var targetLvl = Number(pill.dataset.level);
        if (!targetLvl || targetLvl === state.level) return;

        if (targetLvl > state.unlockedLevel) return;

        levelModal.classList.remove("open");
        startLevel(targetLvl);
    });

    // Старт с Уровня 1 (или выбранного уровня в тренировочном режиме)
    var initialLevel = (session.practiceMode && session.startLevel >= 1 && session.startLevel <= 3)
        ? Number(session.startLevel)
        : 1;
    startLevel(initialLevel);
});
