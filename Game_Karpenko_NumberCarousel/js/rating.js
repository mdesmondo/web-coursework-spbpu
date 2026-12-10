/* ==========================================================================
   rating.js — Логика страницы 3 (финал игры и таблица рейтинга из localStorage)
   ========================================================================== */

document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    var summaryHeading = document.getElementById("summaryHeading");
    var summarySubtext = document.getElementById("summarySubtext");
    var kpiScore = document.getElementById("kpiScore");
    var kpiLevel = document.getElementById("kpiLevel");
    var kpiAccuracy = document.getElementById("kpiAccuracy");
    var kpiTime = document.getElementById("kpiTime");
    var playAgainSameBtn = document.getElementById("playAgainSameBtn");

    var searchPlayerInput = document.getElementById("searchPlayerInput");
    var sortSelect = document.getElementById("sortSelect");
    var onlyCurrentPlayer = document.getElementById("onlyCurrentPlayer");
    var ratingTableBody = document.getElementById("ratingTableBody");
    var toggleJsonBtn = document.getElementById("toggleJsonBtn");
    var exportJsonBtn = document.getElementById("exportJsonBtn");
    var clearRatingBtn = document.getElementById("clearRatingBtn");
    var jsonPreviewBox = document.getElementById("jsonPreviewBox");

    var session = NCStorage.getSession();
    var lastRun = NCStorage.getLastRun(session && session.playerName);

    var STATUS_LABELS = {
        win: { text: "Победа", cls: "win" },
        timeout: { text: "Время вышло", cls: "timeout" },
        loss: { text: "Штрафы", cls: "loss" },
        early: { text: "Досрочно", cls: "early" }
    };

    function renderSummary() {
        if (lastRun) {
            summaryHeading.textContent = "Итоги партии: " + lastRun.playerName;
            var recNote = lastRun.isNewRecord
                ? " Установлен новый личный рекорд — ваша строка в рейтинге обновлена!"
                : " В таблице рейтинга сохранён ваш лучший результат.";
            summarySubtext.textContent = (lastRun.reason || "Партия завершена.") + recNote;
            kpiScore.textContent = lastRun.score;
            kpiLevel.textContent = (lastRun.levelsPassed || 0) + " / 3";
            kpiAccuracy.textContent = (lastRun.accuracy || 0) + "%";
            kpiTime.textContent = NCStorage.formatTime(lastRun.timeSpent || 0);
        } else if (session && session.playerName) {
            summaryHeading.textContent = "Рейтинг игроков · " + session.playerName;
            summarySubtext.textContent = "Завершите партию в игре, чтобы увидеть детальную статистику здесь.";
        }

        if (session && session.playerName) {
            playAgainSameBtn.textContent = "Играть снова (" + session.playerName + ")";
        } else {
            playAgainSameBtn.textContent = "Начать игру";
        }
    }

    function renderTable() {
        var all = NCStorage.getLeaderboard();
        var query = searchPlayerInput.value.trim().toLowerCase();
        var onlyMine = onlyCurrentPlayer.checked && session && session.playerName;
        var currentNameNorm = session && session.playerName ? session.playerName.trim().toLowerCase() : "";

        var filtered = all.filter(function (rec) {
            var nameNorm = (rec.playerName || "").trim().toLowerCase();
            if (onlyMine && nameNorm !== currentNameNorm) return false;
            if (query && nameNorm.indexOf(query) === -1) return false;
            return true;
        });

        var sortBy = sortSelect.value;
        filtered.sort(function (a, b) {
            if (sortBy === "date") return (b.timestamp || 0) - (a.timestamp || 0);
            if (sortBy === "accuracy") return (b.accuracy || 0) - (a.accuracy || 0);
            if (b.score !== a.score) return b.score - a.score;
            return (b.timestamp || 0) - (a.timestamp || 0);
        });

        ratingTableBody.innerHTML = "";

        if (!filtered.length) {
            var trEmpty = document.createElement("tr");
            var tdEmpty = document.createElement("td");
            tdEmpty.colSpan = 10;
            tdEmpty.style.textAlign = "center";
            tdEmpty.style.padding = "28px";
            tdEmpty.style.color = "#64748b";
            tdEmpty.textContent = all.length
                ? "По выбранным фильтрам записей не найдено."
                : "Рейтинг пока пуст. Пройдите игру, чтобы добавить первый результат!";
            trEmpty.appendChild(tdEmpty);
            ratingTableBody.appendChild(trEmpty);
            return;
        }

        filtered.forEach(function (rec, idx) {
            var tr = document.createElement("tr");
            var activeKey = lastRun
                ? NCStorage.normalizePlayerKey(lastRun.playerName)
                : (session && session.playerName ? NCStorage.normalizePlayerKey(session.playerName) : "");
            if (activeKey && NCStorage.normalizePlayerKey(rec.playerName) === activeKey) {
                tr.className = "is-current-run";
            }

            var av = NCStorage.getAvatarById(rec.avatarId);
            var st = STATUS_LABELS[rec.status] || STATUS_LABELS.early;
            var rankDisplay = idx === 0 ? "🥇 1" : idx === 1 ? "🥈 2" : idx === 2 ? "🥉 3" : String(idx + 1);

            var cells = [
                rankDisplay,
                null, // игрок с аватаром
                String(rec.score),
                String(rec.gamesPlayed || 1),
                (rec.levelsPassed || 0) + " / 3 ур.",
                (rec.accuracy || 0) + "%",
                String(rec.penalties || 0),
                NCStorage.formatTime(rec.timeSpent || 0),
                null, // статус
                NCStorage.formatDate(rec.timestamp || Date.now())
            ];

            cells.forEach(function (val, cIdx) {
                var td = document.createElement("td");
                if (cIdx === 1) {
                    var box = document.createElement("span");
                    box.style.display = "inline-flex";
                    box.style.alignItems = "center";
                    box.style.gap = "8px";
                    box.innerHTML = '<span style="width:24px;height:24px;display:inline-flex;">' + av.svg + "</span><span></span>";
                    box.querySelectorAll("span")[1].textContent = rec.playerName;
                    td.appendChild(box);
                } else if (cIdx === 8) {
                    var pill = document.createElement("span");
                    pill.className = "status-pill " + st.cls;
                    pill.textContent = st.text;
                    td.appendChild(pill);
                } else {
                    td.textContent = val;
                }
                tr.appendChild(td);
            });

            ratingTableBody.appendChild(tr);
        });

        jsonPreviewBox.textContent = JSON.stringify(all, null, 2);
    }

    playAgainSameBtn.addEventListener("click", function () {
        if (session && session.playerName) {
            window.location.href = "game.html";
        } else {
            window.location.href = "index.html";
        }
    });

    searchPlayerInput.addEventListener("input", renderTable);
    sortSelect.addEventListener("change", renderTable);
    onlyCurrentPlayer.addEventListener("change", renderTable);

    toggleJsonBtn.addEventListener("click", function () {
        var visible = jsonPreviewBox.style.display === "block";
        jsonPreviewBox.style.display = visible ? "none" : "block";
        toggleJsonBtn.textContent = visible ? "Показать JSON" : "Скрыть JSON";
    });

    exportJsonBtn.addEventListener("click", function () {
        var data = JSON.stringify(NCStorage.getLeaderboard(), null, 2);
        var blob = new Blob([data], { type: "application/json;charset=utf-8" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "Game_Karpenko_NumberCarousel_rating.json";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });

    clearRatingBtn.addEventListener("click", function () {
        if (window.confirm("Очистить всю таблицу рейтинга в localStorage?")) {
            NCStorage.clearLeaderboard();
            lastRun = null;
            renderSummary();
            renderTable();
        }
    });

    renderSummary();
    renderTable();
});
