/*
   splash.js — Логика страницы 1 (заставка и миниавторизация)
*/

   document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    var form = document.getElementById("authForm");
    var nameInput = document.getElementById("playerName");
    var nameError = document.getElementById("nameError");
    var pinInput = document.getElementById("playerPin");
    var pinError = document.getElementById("pinError");
    var pinHint = document.getElementById("pinHint");
    var avatarPicker = document.getElementById("avatarPicker");
    var difficultyPicker = document.getElementById("difficultyPicker");
    var returningBanner = document.getElementById("returningBanner");
    var miniTopList = document.getElementById("miniTopList");

    var selectedAvatar = "pi";
    var selectedDifficulty = "standard";

    // Подстановка данных из прошлой сессии, если игрок уже заходил
    var prevSession = NCStorage.getSession();
    if (prevSession && prevSession.playerName) {
        nameInput.value = prevSession.playerName;
        if (prevSession.avatarId) selectedAvatar = prevSession.avatarId;
        if (prevSession.difficulty && NCStorage.DIFFICULTY_MAP[prevSession.difficulty]) {
            selectedDifficulty = prevSession.difficulty;
        }
    }

    function resetLogin() {
        NCStorage.clearSession();
        pinInput.value = "";
    }
    resetLogin();
    window.addEventListener("pageshow", function (event) {
        if (event.persisted) resetLogin();
    });

    // Динамическая отрисовка выбора аватаров
    function renderAvatars() {
        avatarPicker.innerHTML = "";
        NCStorage.AVATARS.forEach(function (av) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "avatar-option" + (av.id === selectedAvatar ? " selected" : "");
            btn.dataset.avatar = av.id;
            btn.innerHTML = av.svg + "<span>" + av.label + "</span>";
            btn.addEventListener("click", function () {
                selectedAvatar = av.id;
                NCStorage.SoundFX.click();
                renderAvatars();
            });
            avatarPicker.appendChild(btn);
        });
    }

    // Выбор стартовой сложности
    function syncDifficultyButtons() {
        var btns = difficultyPicker.querySelectorAll(".diff-btn");
        btns.forEach(function (btn) {
            btn.classList.toggle("selected", btn.dataset.diff === selectedDifficulty);
        });
    }

    difficultyPicker.addEventListener("click", function (ev) {
        var btn = ev.target.closest(".diff-btn");
        if (!btn) return;
        selectedDifficulty = btn.dataset.diff;
        NCStorage.SoundFX.click();
        syncDifficultyButtons();
    });

    // Проверка: занято ли имя в localStorage
    function checkReturningPlayer() {
        var existingUser = NCStorage.findUser(nameInput.value);
        var best = NCStorage.getPlayerBest(nameInput.value);
        if (existingUser) {
            returningBanner.style.display = "block";
            returningBanner.textContent = best
                ? "Имя «" + existingUser.playerName + "» зарегистрировано (рекорд: " + best.bestScore + " очк., партий: " + best.gamesPlayed + "). Введите ваш ПИН-код для входа."
                : "Имя «" + existingUser.playerName + "» уже зарегистрировано. Введите его ПИН-код для входа или выберите другое имя.";
            if (pinHint) {
                pinHint.textContent = "Введите ПИН-код, заданный при регистрации этого имени.";
            }
        } else {
            returningBanner.style.display = "none";
            if (pinHint) {
                pinHint.textContent = "Придумайте 4 цифры — они закрепят это имя и строку в рейтинге за вами.";
            }
        }
    }

    nameInput.addEventListener("input", function () {
        nameError.textContent = "";
        if (pinError) pinError.textContent = "";
        checkReturningPlayer();
    });

    if (pinInput) {
        pinInput.addEventListener("input", function () {
            pinError.textContent = "";
        });
    }

    // Отрисовка мини-рейтинга Топ-3
    function renderMiniTop() {
        miniTopList.innerHTML = "";
        var list = NCStorage.getLeaderboard().slice(0, 3);
        if (!list.length) {
            var emptyLi = document.createElement("li");
            emptyLi.className = "mini-top-item";
            emptyLi.style.color = "#64748b";
            emptyLi.textContent = "Пока нет записей — станьте первым лидером!";
            miniTopList.appendChild(emptyLi);
            return;
        }
        list.forEach(function (rec, idx) {
            var li = document.createElement("li");
            li.className = "mini-top-item";
            var medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : "🥉";
            li.innerHTML =
                '<span class="mini-top-rank">' + medal + "</span>" +
                '<span class="mini-top-name"></span>' +
                '<span class="mini-top-score">' + rec.score + " очк.</span>";
            li.querySelector(".mini-top-name").textContent = rec.playerName;
            miniTopList.appendChild(li);
        });
    }

    // Валидация имени регулярным выражением (по методичке)
    function validateName(raw) {
        var cleaned = raw.trim();
        if (cleaned.length < 2) {
            return "Введите имя длиной не менее 2 символов.";
        }
        if (cleaned.length > 24) {
            return "Имя не должно превышать 24 символа.";
        }
        var validPattern = /^[А-Яа-яЁёA-Za-z0-9 _-]+$/;
        if (!validPattern.test(cleaned)) {
            return "Используйте буквы, цифры, пробел, дефис или подчёркивание.";
        }
        return "";
    }

    function validatePin(raw) {
        var cleaned = String(raw || "").trim();
        if (!/^\d{4}$/.test(cleaned)) {
            return "ПИН-код должен состоять ровно из 4 цифр.";
        }
        return "";
    }

    document.getElementById("practiceStartBtns").addEventListener("click", function (event) {
        var button = event.target.closest("[data-practice-level]");
        if (!button) return;
        var params = new URLSearchParams({
            practice: button.dataset.practiceLevel,
            difficulty: selectedDifficulty,
            avatar: selectedAvatar
        });
        window.location.href = "pages/game.html?" + params.toString();
    });

    form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var err = validateName(nameInput.value);
        if (err) {
            nameError.textContent = err;
            nameInput.focus();
            NCStorage.SoundFX.wrong();
            return;
        }

        var pErr = validatePin(pinInput.value);
        if (pErr) {
            pinError.textContent = pErr;
            pinInput.focus();
            NCStorage.SoundFX.wrong();
            return;
        }

        var auth = NCStorage.authenticateOrRegister(nameInput.value, pinInput.value.trim(), selectedAvatar);
        if (!auth.ok) {
            pinError.textContent = auth.error;
            pinInput.value = "";
            pinInput.focus();
            NCStorage.SoundFX.wrong();
            return;
        }

        var session = {
            playerName: auth.user.playerName,
            avatarId: selectedAvatar,
            difficulty: selectedDifficulty,
            practiceMode: false,
            startLevel: 1,
            authenticated: true,
            startedAt: Date.now()
        };

        if (!NCStorage.saveSession(session) || !NCStorage.getSession()) {
            pinError.textContent = "Для входа разрешите хранение данных в браузере.";
            return;
        }
        window.location.href = "pages/game.html";
    });

    renderAvatars();
    syncDifficultyButtons();
    checkReturningPlayer();
    renderMiniTop();
});

// На узком экране каждая вкладка занимает одну страницу.
document.addEventListener("DOMContentLoaded", function () {
    const grid = document.querySelector(".splash-grid");
    const info = grid.firstElementChild;
    const auth = grid.querySelector(".auth-card");
    const tabs = document.createElement("div");
    tabs.className = "section-tabs";
    grid.before(tabs);
    const narrow = matchMedia("(max-width: 960px)");
    let active = 0;
    function show(i) {
        active = i;
        tabs.hidden = !narrow.matches;
        info.hidden = narrow.matches && i === 0;
        auth.hidden = narrow.matches && i === 1;
        Array.from(tabs.children).forEach(function (button, index) {
            button.className = "btn btn-sm " + (index === i ? "btn-primary" : "btn-secondary");
            button.setAttribute("aria-pressed", index === i);
        });
    }
    ["Вход и топ-3", "Уровни и правила"].forEach(function (label, i) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.onclick = () => show(i);
        tabs.append(button);
    });
    document.querySelector('a[href="#authForm"]').addEventListener("click", function (event) {
        event.preventDefault();
        show(0);
        document.getElementById("playerPin").focus({preventScroll: true});
    });
    narrow.addEventListener("change", () => show(active));
    show(0);
});

// Размер меняется при смене вкладки, появлении ошибок и повороте экрана.
document.addEventListener("DOMContentLoaded", function () {
    const page = document.createElement("div");
    page.className = "fit-page";
    document.body.prepend(page);
    page.append(document.querySelector(".app-topbar"), document.querySelector("main"));
    function fit() {
        const scale = Math.min(1, (window.innerHeight - 3) / page.offsetHeight,
            window.innerWidth / Math.max(page.offsetWidth, page.scrollWidth));
        page.style.setProperty("--fit", scale);
    }
    new ResizeObserver(fit).observe(page);
    window.addEventListener("resize", fit);
    fit();
});
