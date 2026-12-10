/* ==========================================================================
   levels.js — Процедурная генерация вопросов для 3 уровней игры
   ========================================================================== */

(function (global) {
    "use strict";

    function randInt(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function shuffle(arr) {
        var copy = arr.slice();
        for (var i = copy.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = copy[i];
            copy[i] = copy[j];
            copy[j] = tmp;
        }
        return copy;
    }

    function isPrime(n) {
        if (n < 2) return false;
        for (var i = 2; i * i <= n; i++) {
            if (n % i === 0) return false;
        }
        return true;
    }

    function digitSum(n) {
        return String(Math.abs(n)).split("").reduce(function (acc, ch) {
            return acc + Number(ch);
        }, 0);
    }

    /* ======================================================================
       УРОВЕНЬ 1: «Числовая карусель» — выбор чисел по правилу в нужном порядке
       ====================================================================== */
    var LEVEL1_RULES = [
        {
            id: "even_asc",
            title: "Выберите все ЧЁТНЫЕ числа по возрастанию",
            order: "asc",
            predicate: function (n) { return n % 2 === 0; },
            poolMin: 2,
            poolMax: 40
        },
        {
            id: "odd_asc",
            title: "Выберите все НЕЧЁТНЫЕ числа по возрастанию",
            order: "asc",
            predicate: function (n) { return n % 2 !== 0; },
            poolMin: 3,
            poolMax: 41
        },
        {
            id: "mult3_asc",
            title: "Выберите все числа, КРАТНЫЕ 3, по возрастанию",
            order: "asc",
            predicate: function (n) { return n % 3 === 0; },
            poolMin: 3,
            poolMax: 45
        },
        {
            id: "mult5_desc",
            title: "Выберите все числа, КРАТНЫЕ 5, по убыванию",
            order: "desc",
            predicate: function (n) { return n % 5 === 0; },
            poolMin: 5,
            poolMax: 60
        },
        {
            id: "prime_asc",
            title: "Выберите все ПРОСТЫЕ числа по возрастанию",
            order: "asc",
            predicate: isPrime,
            poolMin: 2,
            poolMax: 37
        },
        {
            id: "squares_asc",
            title: "Выберите все КВАДРАТЫ целых чисел по возрастанию",
            order: "asc",
            predicate: function (n) {
                var r = Math.round(Math.sqrt(n));
                return n >= 4 && r * r === n;
            },
            poolMin: 4,
            poolMax: 64
        },
        {
            id: "gt25_desc",
            title: "Выберите все числа БОЛЬШЕ 25 по убыванию",
            order: "desc",
            predicate: function (n) { return n > 25; },
            poolMin: 5,
            poolMax: 55
        },
        {
            id: "dsum_asc",
            title: "Выберите числа с СУММОЙ ЦИФР ≥ 9 по возрастанию",
            order: "asc",
            predicate: function (n) { return digitSum(n) >= 9; },
            poolMin: 10,
            poolMax: 69
        }
    ];

    function generateLevel1Rounds(count) {
        var chosenRules = shuffle(LEVEL1_RULES).slice(0, count || 4);
        return chosenRules.map(function (rule, roundIdx) {
            var matchingPool = [];
            var distractorPool = [];
            for (var n = rule.poolMin; n <= rule.poolMax; n++) {
                if (rule.predicate(n)) matchingPool.push(n);
                else distractorPool.push(n);
            }
            var targetCount = roundIdx >= 2 ? 4 : 3;
            var totalCards = 8;
            var targets = shuffle(matchingPool).slice(0, targetCount);
            var distractors = shuffle(distractorPool).slice(0, totalCards - targetCount);

            var expectedOrder = targets.slice().sort(function (a, b) {
                return rule.order === "asc" ? a - b : b - a;
            });

            var cards = shuffle(targets.concat(distractors)).map(function (val, idx) {
                return {
                    value: val,
                    emblemIndex: (val + idx) % 6,
                    hotkey: idx + 1
                };
            });

            return {
                type: "carousel",
                ruleTitle: rule.title,
                expectedOrder: expectedOrder,
                cards: cards
            };
        });
    }

    /* ======================================================================
       УРОВЕНЬ 2: «Поймай зависимость» (прогрессии + числовые загадки)
       ====================================================================== */
    function makeUniqueWrongValues(correctVal, count) {
        var set = {};
        set[correctVal] = true;
        var wrongs = [];
        var deltas = [-9, -6, -4, -3, -2, -1, 1, 2, 3, 4, 6, 8, 10, 12];
        var shuffledDeltas = shuffle(deltas);
        for (var i = 0; i < shuffledDeltas.length && wrongs.length < count; i++) {
            var cand = correctVal + shuffledDeltas[i];
            if (cand > 0 && !set[cand]) {
                set[cand] = true;
                wrongs.push(cand);
            }
        }
        var fallback = correctVal + 15;
        while (wrongs.length < count) {
            if (!set[fallback]) {
                set[fallback] = true;
                wrongs.push(fallback);
            }
            fallback += 3;
        }
        return wrongs;
    }

    function buildSequenceRound(kind) {
        var seq = [];
        var answer = 0;
        var depName = "";
        var explanation = "";

        if (kind === "arithmetic") {
            var start = randInt(2, 18);
            var step = randInt(3, 9);
            for (var i = 0; i < 4; i++) seq.push(start + i * step);
            answer = start + 4 * step;
            depName = "Арифметическая прогрессия";
            explanation = "Каждый шаг прибавляется +" + step;
        } else if (kind === "geometric") {
            var gStart = randInt(1, 4);
            var ratio = randInt(2, 3);
            for (var g = 0; g < 4; g++) seq.push(gStart * Math.pow(ratio, g));
            answer = gStart * Math.pow(ratio, 4);
            depName = "Геометрическая прогрессия";
            explanation = "Каждый элемент умножается на " + ratio;
        } else if (kind === "fibonacci") {
            var a = randInt(1, 4);
            var b = randInt(2, 6);
            seq = [a, b, a + b, a + 2 * b, 2 * a + 3 * b];
            answer = 3 * a + 5 * b;
            depName = "Зависимость Фибоначчи";
            explanation = "Каждое число равно сумме двух предыдущих";
        } else if (kind === "squares") {
            var base = randInt(1, 5);
            for (var s = 0; s < 4; s++) seq.push((base + s) * (base + s));
            answer = (base + 4) * (base + 4);
            depName = "Квадраты натуральных чисел";
            explanation = "Последовательные квадраты: " + base + "², " + (base + 1) + "²...";
        } else {
            // Чередующаяся зависимость (+a, -b)
            var x0 = randInt(6, 15);
            var up = randInt(4, 8);
            var down = randInt(2, up - 1);
            seq = [x0, x0 + up, x0 + up - down, x0 + 2 * up - down, x0 + 2 * up - 2 * down];
            answer = seq[4] + up;
            depName = "Чередование (+" + up + ", −" + down + ")";
            explanation = "Поочерёдно прибавляем " + up + " и вычитаем " + down;
        }

        var otherTypes = shuffle([
            "Арифметическая прогрессия",
            "Геометрическая прогрессия",
            "Зависимость Фибоначчи",
            "Квадраты натуральных чисел",
            "Чередование прибавления и вычитания"
        ]).filter(function (t) { return t !== depName && !(kind === "alternating" && t === "Чередование прибавления и вычитания"); });

        var wrongVals = makeUniqueWrongValues(answer, 3);
        var options = [
            { value: answer, label: depName, isCorrect: true },
            { value: wrongVals[0], label: otherTypes[0], isCorrect: false },
            { value: wrongVals[1], label: otherTypes[1], isCorrect: false },
            { value: wrongVals[2], label: otherTypes[2], isCorrect: false }
        ];

        return {
            type: "sequence",
            title: "Определите зависимость и следующее число",
            sequence: seq,
            answer: answer,
            depName: depName,
            explanation: explanation,
            options: shuffle(options)
        };
    }

    function buildRiddleRound() {
        var variant = randInt(0, 2);
        var riddleText = "";
        var answer = 0;
        var svg = "";
        var explanation = "";

        if (variant === 0) {
            var x = randInt(4, 14);
            var mult = randInt(2, 5);
            var add = randInt(3, 12);
            var res = x * mult + add;
            riddleText =
                "Числовая загадка: я задумал число, умножил его на " + mult +
                ", прибавил " + add + " и получил " + res + ". Какое число я задумал?";
            answer = x;
            explanation = "(" + res + " − " + add + ") ÷ " + mult + " = " + x;
            svg = '<svg viewBox="0 0 64 64" fill="none"><rect x="6" y="8" width="52" height="48" rx="12" fill="#dbeafe" stroke="#2563eb" stroke-width="3"/><text x="32" y="41" text-anchor="middle" font-size="28" font-weight="800" fill="#1d4ed8">?</text></svg>';
        } else if (variant === 1) {
            var mid = randInt(7, 20);
            var sum3 = mid * 3;
            riddleText =
                "Числовая загадка: сумма трёх последовательных целых чисел равна " +
                sum3 + ". Назовите НАИБОЛЬШЕЕ из этих трёх чисел.";
            answer = mid + 1;
            explanation = "Числа: " + (mid - 1) + ", " + mid + ", " + (mid + 1);
            svg = '<svg viewBox="0 0 64 64" fill="none"><circle cx="20" cy="34" r="10" fill="#dcfce7" stroke="#16a34a" stroke-width="2.5"/><circle cx="34" cy="26" r="11" fill="#dbeafe" stroke="#2563eb" stroke-width="2.5"/><circle cx="46" cy="38" r="12" fill="#fef3c7" stroke="#d97706" stroke-width="2.5"/></svg>';
        } else {
            var h = randInt(10, 17);
            var m1 = randInt(10, 40);
            var diff = randInt(25, 55);
            var totalMin = h * 60 + m1 + diff;
            var h2 = Math.floor(totalMin / 60);
            var m2 = totalMin % 60;
            var t1 = h + ":" + String(m1).padStart(2, "0");
            var t2 = h2 + ":" + String(m2).padStart(2, "0");
            riddleText =
                "Загадка со временем: сейчас на часах " + t1 +
                ". Сколько минут пройдёт до " + t2 + "?";
            answer = diff;
            explanation = "От " + t1 + " до " + t2 + " ровно " + diff + " мин.";
            svg = '<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="24" fill="#fef3c7" stroke="#d97706" stroke-width="3"/><line x1="32" y1="32" x2="32" y2="17" stroke="#1e293b" stroke-width="3.5" stroke-linecap="round"/><line x1="32" y1="32" x2="45" y2="36" stroke="#2563eb" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="32" r="3" fill="#1e293b"/></svg>';
        }

        var wrongVals = makeUniqueWrongValues(answer, 3);
        var options = [
            { value: answer, label: "Ответ на загадку", isCorrect: true },
            { value: wrongVals[0], label: "Ответ на загадку", isCorrect: false },
            { value: wrongVals[1], label: "Ответ на загадку", isCorrect: false },
            { value: wrongVals[2], label: "Ответ на загадку", isCorrect: false }
        ];

        return {
            type: "riddle",
            title: "Разгадайте числовую загадку",
            riddleText: riddleText,
            svg: svg,
            answer: answer,
            explanation: explanation,
            options: shuffle(options)
        };
    }

    function generateLevel2Rounds(count) {
        var kinds = shuffle(["arithmetic", "geometric", "fibonacci", "squares", "alternating"]);
        var rounds = [];
        var seqCount = Math.max(1, (count || 4) - 1);
        for (var i = 0; i < seqCount; i++) {
            rounds.push(buildSequenceRound(kinds[i]));
        }
        rounds.push(buildRiddleRound());
        return shuffle(rounds);
    }

    /* ======================================================================
       УРОВЕНЬ 3: «Собери арифметическое выражение» (Drag & Drop)
       ====================================================================== */
    function evaluateTokens(tokens) {
        // tokens = [num, op, num] или [num, op, num, op, num]
        var nums = [];
        var ops = [];
        for (var i = 0; i < tokens.length; i++) {
            if (i % 2 === 0) {
                nums.push(Number(tokens[i]));
            } else {
                ops.push(tokens[i]);
            }
        }

        // Сначала выполняем × и ÷
        var reducedNums = [nums[0]];
        var reducedOps = [];
        for (var j = 0; j < ops.length; j++) {
            var op = ops[j];
            var nextNum = nums[j + 1];
            if (op === "×") {
                reducedNums[reducedNums.length - 1] *= nextNum;
            } else if (op === "÷") {
                if (nextNum === 0 || reducedNums[reducedNums.length - 1] % nextNum !== 0) {
                    return null;
                }
                reducedNums[reducedNums.length - 1] /= nextNum;
            } else {
                reducedOps.push(op);
                reducedNums.push(nextNum);
            }
        }

        // Затем + и −
        var result = reducedNums[0];
        for (var k = 0; k < reducedOps.length; k++) {
            if (reducedOps[k] === "+") result += reducedNums[k + 1];
            else if (reducedOps[k] === "−") result -= reducedNums[k + 1];
        }
        return result;
    }

    function buildExpressionRound(isThreeOperands) {
        var numTiles = [];
        var opTiles = [];
        var target = 0;
        var solutionStr = "";

        if (!isThreeOperands) {
            var opChoices = ["+", "−", "×", "÷"];
            var op = opChoices[randInt(0, opChoices.length - 1)];
            var a, b;
            if (op === "+") {
                a = randInt(5, 22);
                b = randInt(4, 19);
                target = a + b;
            } else if (op === "−") {
                b = randInt(4, 15);
                target = randInt(5, 24);
                a = target + b;
            } else if (op === "×") {
                a = randInt(3, 9);
                b = randInt(3, 9);
                target = a * b;
            } else {
                b = randInt(2, 8);
                target = randInt(3, 12);
                a = b * target;
            }
            solutionStr = a + " " + op + " " + b + " = " + target;
            numTiles = [a, b, randInt(2, 18), randInt(4, 25)];
            var extraOp = shuffle(opChoices.filter(function (o) { return o !== op; }))[0];
            opTiles = [op, extraOp];
        } else {
            // 3 операнда: a op1 b op2 c
            var a3 = randInt(2, 9);
            var b3 = randInt(2, 8);
            var c3 = randInt(2, 12);
            var op1 = Math.random() < 0.55 ? "×" : "+";
            var op2 = Math.random() < 0.5 ? "+" : "−";
            var calc = evaluateTokens([a3, op1, b3, op2, c3]);
            if (calc === null || calc <= 0) {
                op2 = "+";
                calc = evaluateTokens([a3, op1, b3, op2, c3]);
            }
            target = calc;
            solutionStr = a3 + " " + op1 + " " + b3 + " " + op2 + " " + c3 + " = " + target;
            numTiles = [a3, b3, c3, randInt(2, 11), randInt(3, 14)];
            var thirdOp = shuffle(["+", "−", "×"].filter(function (o) { return o !== op1 && o !== op2; }))[0] || "−";
            opTiles = [op1, op2, thirdOp];
        }

        var tiles = [];
        numTiles.forEach(function (n, idx) {
            tiles.push({ id: "n_" + idx + "_" + Math.random().toString(36).slice(2, 6), kind: "num", value: String(n) });
        });
        opTiles.forEach(function (o, idx) {
            tiles.push({ id: "o_" + idx + "_" + Math.random().toString(36).slice(2, 6), kind: "op", value: o });
        });

        return {
            type: "expression",
            slotPattern: isThreeOperands ? ["num", "op", "num", "op", "num"] : ["num", "op", "num"],
            target: target,
            solutionHint: solutionStr,
            tiles: shuffle(tiles)
        };
    }

    function generateLevel3Rounds(count) {
        var total = count || 4;
        var rounds = [];
        for (var i = 0; i < total; i++) {
            rounds.push(buildExpressionRound(i >= 2));
        }
        return rounds;
    }

    global.NCLevels = {
        generateLevel1Rounds: generateLevel1Rounds,
        generateLevel2Rounds: generateLevel2Rounds,
        generateLevel3Rounds: generateLevel3Rounds,
        evaluateTokens: evaluateTokens
    };
})(window);
